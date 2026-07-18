"""Kronos inference layer.

Loads the real Kronos-mini foundation model (NeoQuasar/Kronos-mini) + its
Binary Spherical Quantization tokenizer (NeoQuasar/Kronos-Tokenizer-2k) from the
HuggingFace Hub and runs autoregressive forecasting on OHLCV candles.

Unlike the vanilla KronosPredictor (which averages all sampled paths into one),
this service keeps every sampled path so we can build a confidence band and a
coarse-trend vs fine-detail visualisation.
"""
import threading
import numpy as np
import pandas as pd
import torch

from kronos_model import Kronos, KronosTokenizer, KronosPredictor
from kronos_model.kronos import sample_from_logits, calc_time_stamps

CLIP = 5
CUDA_AVAILABLE = torch.cuda.is_available()
DEVICE = "cuda:0" if CUDA_AVAILABLE else "cpu"
DEFAULT_MODEL = "mini"

# Kronos model zoo (HuggingFace Hub). small/base are heavy and gated to GPU only.
MODEL_ZOO = {
    "mini": {"name": "Kronos-mini", "model": "NeoQuasar/Kronos-mini",
             "tokenizer": "NeoQuasar/Kronos-Tokenizer-2k", "params": "4.1M",
             "context": 512, "cpu_ok": True},
    "small": {"name": "Kronos-small", "model": "NeoQuasar/Kronos-small",
              "tokenizer": "NeoQuasar/Kronos-Tokenizer-base", "params": "24.7M",
              "context": 512, "cpu_ok": False},
    "base": {"name": "Kronos-base", "model": "NeoQuasar/Kronos-base",
             "tokenizer": "NeoQuasar/Kronos-Tokenizer-base", "params": "102.3M",
             "context": 512, "cpu_ok": False},
}

_predictors = {}
_lock = threading.Lock()


def model_enabled(key):
    spec = MODEL_ZOO.get(key)
    return bool(spec) and (CUDA_AVAILABLE or spec["cpu_ok"])


def list_models():
    models = []
    for key, spec in MODEL_ZOO.items():
        enabled = CUDA_AVAILABLE or spec["cpu_ok"]
        models.append({
            "key": key, "name": spec["name"], "params": spec["params"],
            "context": spec["context"], "enabled": enabled,
            "reason": None if enabled else "Requires GPU (too slow on CPU)",
        })
    return {
        "device": "cuda" if CUDA_AVAILABLE else "cpu",
        "cuda": CUDA_AVAILABLE,
        "default": DEFAULT_MODEL,
        "models": models,
    }


def get_predictor(model_key=DEFAULT_MODEL):
    """Lazily load & cache a KronosPredictor per model (thread-safe)."""
    if model_key not in MODEL_ZOO:
        raise ValueError(f"Unknown model '{model_key}'")
    if not model_enabled(model_key):
        raise ValueError(f"{MODEL_ZOO[model_key]['name']} requires a GPU")
    if model_key not in _predictors:
        with _lock:
            if model_key not in _predictors:
                spec = MODEL_ZOO[model_key]
                tok = KronosTokenizer.from_pretrained(spec["tokenizer"])
                mdl = Kronos.from_pretrained(spec["model"])
                _predictors[model_key] = KronosPredictor(
                    mdl, tok, device=DEVICE, max_context=min(spec["context"], 512), clip=CLIP,
                )
    return _predictors[model_key]


@torch.no_grad()
def _ar_inference_paths(tokenizer, model, x, x_stamp, y_stamp, max_context, pred_len,
                        clip=5, T=1.0, top_k=0, top_p=0.9, sample_count=1):
    """Autoregressive inference that returns EVERY sampled path (no averaging).

    Mirrors kronos_model.kronos.auto_regressive_inference but returns an array of
    shape (sample_count, seq_len, features) for a single input series.
    """
    x = torch.clip(x, -clip, clip)
    device = x.device
    x = x.unsqueeze(1).repeat(1, sample_count, 1, 1).reshape(-1, x.size(1), x.size(2)).to(device)
    x_stamp = x_stamp.unsqueeze(1).repeat(1, sample_count, 1, 1).reshape(-1, x_stamp.size(1), x_stamp.size(2)).to(device)
    y_stamp = y_stamp.unsqueeze(1).repeat(1, sample_count, 1, 1).reshape(-1, y_stamp.size(1), y_stamp.size(2)).to(device)

    x_token = tokenizer.encode(x, half=True)
    initial_seq_len = x.size(1)
    batch_size = x_token[0].size(0)
    total_seq_len = initial_seq_len + pred_len
    full_stamp = torch.cat([x_stamp, y_stamp], dim=1)

    generated_pre = x_token[0].new_empty(batch_size, pred_len)
    generated_post = x_token[1].new_empty(batch_size, pred_len)

    pre_buffer = x_token[0].new_zeros(batch_size, max_context)
    post_buffer = x_token[1].new_zeros(batch_size, max_context)
    buffer_len = min(initial_seq_len, max_context)
    if buffer_len > 0:
        start_idx = max(0, initial_seq_len - max_context)
        pre_buffer[:, :buffer_len] = x_token[0][:, start_idx:start_idx + buffer_len]
        post_buffer[:, :buffer_len] = x_token[1][:, start_idx:start_idx + buffer_len]

    for i in range(pred_len):
        current_seq_len = initial_seq_len + i
        window_len = min(current_seq_len, max_context)
        if current_seq_len <= max_context:
            input_tokens = [pre_buffer[:, :window_len], post_buffer[:, :window_len]]
        else:
            input_tokens = [pre_buffer, post_buffer]

        context_end = current_seq_len
        context_start = max(0, context_end - max_context)
        current_stamp = full_stamp[:, context_start:context_end, :].contiguous()

        s1_logits, context = model.decode_s1(input_tokens[0], input_tokens[1], current_stamp)
        s1_logits = s1_logits[:, -1, :]
        sample_pre = sample_from_logits(s1_logits, temperature=T, top_k=top_k, top_p=top_p, sample_logits=True)

        s2_logits = model.decode_s2(context, sample_pre)
        s2_logits = s2_logits[:, -1, :]
        sample_post = sample_from_logits(s2_logits, temperature=T, top_k=top_k, top_p=top_p, sample_logits=True)

        generated_pre[:, i] = sample_pre.squeeze(-1)
        generated_post[:, i] = sample_post.squeeze(-1)

        if current_seq_len < max_context:
            pre_buffer[:, current_seq_len] = sample_pre.squeeze(-1)
            post_buffer[:, current_seq_len] = sample_post.squeeze(-1)
        else:
            pre_buffer.copy_(torch.roll(pre_buffer, shifts=-1, dims=1))
            post_buffer.copy_(torch.roll(post_buffer, shifts=-1, dims=1))
            pre_buffer[:, -1] = sample_pre.squeeze(-1)
            post_buffer[:, -1] = sample_post.squeeze(-1)

    full_pre = torch.cat([x_token[0], generated_pre], dim=1)
    full_post = torch.cat([x_token[1], generated_post], dim=1)
    context_start = max(0, total_seq_len - max_context)
    input_tokens = [
        full_pre[:, context_start:total_seq_len].contiguous(),
        full_post[:, context_start:total_seq_len].contiguous(),
    ]
    z = tokenizer.decode(input_tokens, half=True)
    z = z.reshape(-1, sample_count, z.size(1), z.size(2))  # (num_series, sample_count, seq, feat)
    preds = z.cpu().numpy()
    return preds[:, :, -pred_len:, :]  # (num_series, sample_count, pred_len, feat)


def _paths_to_dict(paths, y_timestamp, sample_count):
    """paths: (sample_count, pred_len, feat) already denormalised -> response dict."""
    price_cols = ['open', 'high', 'low', 'close']
    close_idx = price_cols.index('close')
    close_paths = paths[:, :, close_idx]

    median = np.median(paths, axis=0)
    close_median = np.median(close_paths, axis=0)
    close_p10 = np.percentile(close_paths, 10, axis=0)
    close_p90 = np.percentile(close_paths, 90, axis=0)

    return {
        'timestamps': [ts.isoformat() for ts in y_timestamp],
        'median': {
            'open': median[:, 0].tolist(),
            'high': median[:, 1].tolist(),
            'low': median[:, 2].tolist(),
            'close': median[:, 3].tolist(),
            'volume': median[:, 4].tolist(),
        },
        'close_p10': close_p10.tolist(),
        'close_p90': close_p90.tolist(),
        'close_paths': close_paths.tolist(),
        'sample_count': int(sample_count),
    }


def _prep_series(df, x_timestamp, y_timestamp):
    """Normalise a single OHLCV series; returns (x_norm, x_stamp, y_stamp, mean, std)."""
    price_cols = ['open', 'high', 'low', 'close']
    vol_col, amt_col = 'volume', 'amount'
    df = df.copy()
    if vol_col not in df.columns:
        df[vol_col] = 0.0
    if amt_col not in df.columns:
        df[amt_col] = df[vol_col] * df[price_cols].mean(axis=1)

    x = df[price_cols + [vol_col, amt_col]].values.astype(np.float32)
    x_mean, x_std = np.mean(x, axis=0), np.std(x, axis=0)
    x_norm = np.clip((x - x_mean) / (x_std + 1e-5), -CLIP, CLIP)
    x_stamp = calc_time_stamps(x_timestamp).values.astype(np.float32)
    y_stamp = calc_time_stamps(y_timestamp).values.astype(np.float32)
    return x_norm, x_stamp, y_stamp, x_mean, x_std


def forecast(df, x_timestamp, y_timestamp, pred_len, T=1.0, top_p=0.9, top_k=0, sample_count=10, model=DEFAULT_MODEL):
    """Run Kronos on a single series and return all sampled OHLCV paths + bands."""
    predictor = get_predictor(model)
    x_norm, x_stamp, y_stamp, x_mean, x_std = _prep_series(df, x_timestamp, y_timestamp)

    x_t = torch.from_numpy(x_norm[np.newaxis, :]).to(DEVICE)
    xs_t = torch.from_numpy(x_stamp[np.newaxis, :]).to(DEVICE)
    ys_t = torch.from_numpy(y_stamp[np.newaxis, :]).to(DEVICE)

    all_paths = _ar_inference_paths(
        predictor.tokenizer, predictor.model, x_t, xs_t, ys_t,
        predictor.max_context, pred_len, CLIP, T, top_k, top_p, sample_count,
    )  # (1, sample_count, pred_len, feat)
    paths = all_paths[0] * (x_std + 1e-5) + x_mean
    return _paths_to_dict(paths, y_timestamp, sample_count)


def forecast_batch(inputs, pred_len, T=1.0, top_p=0.9, top_k=0, sample_count=10, model=DEFAULT_MODEL):
    """Batch-forecast multiple series in one GPU/CPU-parallel pass (Kronos predict_batch style).

    inputs: list of {"df", "x_timestamp", "y_timestamp"} — all must share the same
    historical length. Returns a list of forecast dicts in the same order.
    """
    predictor = get_predictor(model)
    x_list, xs_list, ys_list, means, stds = [], [], [], [], []
    seq_lens = set()
    for item in inputs:
        x_norm, x_stamp, y_stamp, x_mean, x_std = _prep_series(
            item["df"], item["x_timestamp"], item["y_timestamp"]
        )
        x_list.append(x_norm)
        xs_list.append(x_stamp)
        ys_list.append(y_stamp)
        means.append(x_mean)
        stds.append(x_std)
        seq_lens.add(x_norm.shape[0])

    if len(seq_lens) != 1:
        raise ValueError(f"Batch forecast requires equal history lengths, got {seq_lens}")

    x_t = torch.from_numpy(np.stack(x_list, axis=0)).to(DEVICE)
    xs_t = torch.from_numpy(np.stack(xs_list, axis=0)).to(DEVICE)
    ys_t = torch.from_numpy(np.stack(ys_list, axis=0)).to(DEVICE)

    all_paths = _ar_inference_paths(
        predictor.tokenizer, predictor.model, x_t, xs_t, ys_t,
        predictor.max_context, pred_len, CLIP, T, top_k, top_p, sample_count,
    )  # (num_series, sample_count, pred_len, feat)

    results = []
    for i, item in enumerate(inputs):
        paths = all_paths[i] * (stds[i] + 1e-5) + means[i]
        results.append(_paths_to_dict(paths, item["y_timestamp"], sample_count))
    return results

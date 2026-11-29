"""Compare instance labels to independent positive reference masks.

The CTC example has sparse annotated nuclei. Background is NOT a negative
reference: full-image precision, cell-count error, IoU and Dice are invalid.
Only per-annotated-object overlap and recall at an explicit IoU cutoff are
reported. Supply representative, complete annotations for broader evaluation.
"""
import numpy as np
import pandas as pd
from scipy.optimize import linear_sum_assignment


def compare_sparse_labels(predicted, reference, threshold=.5):
    if predicted.shape != reference.shape:
        raise ValueError("Reference and prediction pixel grids differ")
    truth_ids=np.unique(reference);truth_ids=truth_ids[truth_ids>0]
    pred_ids=np.unique(predicted);pred_ids=pred_ids[pred_ids>0]
    scores=np.zeros((len(truth_ids),len(pred_ids)))
    dice=np.zeros_like(scores)
    for i,truth in enumerate(truth_ids):
        a=reference==truth
        for j,pred in enumerate(pred_ids):
            b=predicted==pred;intersection=np.count_nonzero(a&b)
            scores[i,j]=intersection/np.count_nonzero(a|b)
            dice[i,j]=2*intersection/(np.count_nonzero(a)+np.count_nonzero(b))
    assignment=dict(zip(*linear_sum_assignment(-scores))) if scores.size else {}
    rows=[]
    for i,truth in enumerate(truth_ids):
        j=assignment.get(i)
        iou=float(scores[i,j]) if j is not None else 0
        rows.append(dict(reference_id=int(truth),prediction_id=int(pred_ids[j]) if j is not None else None,
                         iou=iou,dice=float(dice[i,j]) if j is not None else 0,
                         matched_at_iou_threshold=bool(iou>=threshold),iou_threshold=threshold))
    return pd.DataFrame(rows)

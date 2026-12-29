import json, os, re
import numpy as np
from bs4 import BeautifulSoup
from sklearn.ensemble import RandomForestClassifier

REGIONS = ["xsmb", "xsmt", "xsmn"]

def extract_prizes(item):
    if "prizes" in item and item["prizes"]:
        return item["prizes"]
    soup = BeautifulSoup(item.get("html", ""), "html.parser")
    nums = re.findall(r'\b\d{2,6}\b', soup.get_text(" "))
    return [n for n in nums if len(n) >= 2]

def build_features(history_sets, day_idx, num_str):
    # Đặc trưng: [hôm qua có về?, tần suất 7 ngày, tần suất 30 ngày, độ gan hiện tại]
    f_prev = 1 if num_str in history_sets[day_idx] else 0
    f_7 = sum(1 for k in range(day_idx, min(day_idx + 7, len(history_sets))) if num_str in history_sets[k])
    f_30 = sum(1 for k in range(day_idx, min(day_idx + 30, len(history_sets))) if num_str in history_sets[k])
    gap = 30
    for k in range(day_idx, min(day_idx + 30, len(history_sets))):
        if num_str in history_sets[k]:
            gap = k - day_idx
            break
    return [f_prev, f_7, f_30, gap]

def train_region(reg):
    file_path = f"data_{reg}.json"
    if not os.path.exists(file_path):
        return
    with open(file_path, "r", encoding="utf-8") as f:
        raw = json.load(f)[:90]

    history_sets = []
    for item in raw:
        prizes = extract_prizes(item)
        history_sets.append(set(p[-2:] for p in prizes if len(p) >= 2))

    if len(history_sets) < 20:
        return

    X_train, y_train = [], []
    # Huấn luyện trên 45 ngày gần nhất
    for d in range(1, min(46, len(history_sets) - 10)):
        for i in range(100):
            n_str = f"{i:02d}"
            X_train.append(build_features(history_sets, d, n_str))
            y_train.append(1 if n_str in history_sets[d - 1] else 0)

    clf = RandomForestClassifier(n_estimators=100, max_depth=6, random_state=42, class_weight="balanced")
    clf.fit(X_train, y_train)

    # Dự đoán xác suất cho ngày mai (offset = 0)
    probs = {}
    X_pred = [build_features(history_sets, 0, f"{i:02d}") for i in range(100)]
    pred_probs = clf.predict_proba(X_pred)[:, 1]
    for i in range(100):
        probs[f"{i:02d}"] = round(float(pred_probs[i]), 4)

    with open(f"ml_predict_{reg}.json", "w", encoding="utf-8") as f:
        json.dump({"updated_from": raw[0].get("date", ""), "ml_scores": probs}, f, ensure_ascii=False)

if __name__ == "__main__":
    for r in REGIONS:
        train_region(r)

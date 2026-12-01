import streamlit as st

from dash_utils import charts
from dash_utils.data_loader import RESULT_LABEL, all_teams, latest_season_teams, load_features, load_matches
from dash_utils.predictor import build_pair_row, predict_pair

st.title("🔮 Dự đoán trận đấu")

matches, features = load_matches(), load_features()
only_current = st.toggle("Chỉ hiện các đội của mùa gần nhất", value=True)
teams = latest_season_teams(matches) if only_current else all_teams(matches)

c1, c2 = st.columns(2)
home = c1.selectbox("Đội chủ nhà", teams, index=0)
away = c2.selectbox("Đội khách", [t for t in teams if t != home], index=0)

row, source = build_pair_row(features, matches, home, away)
res = predict_pair(row)

if source == "fixture":
    st.success("Dùng đặc trưng của trận sắp diễn ra trong lịch thi đấu.")
else:
    st.info("Cặp đấu giả định: đặc trưng được ghép từ trạng thái gần nhất của mỗi đội (Elo, phong độ 5 trận...).")

k1, k2, k3 = st.columns(3)
k1.metric("Kết quả dự đoán", RESULT_LABEL[res["pred_result"]])
k2.metric("Tỷ số dự đoán (chủ – khách)", res["pred_score"].replace("-", " – "))
k3.metric("Bàn thắng kỳ vọng", f"{res['exp_home_goals']:.2f} – {res['exp_away_goals']:.2f}")

left, right = st.columns(2)
left.plotly_chart(charts.hda_prob_bar(res["p_home"], res["p_draw"], res["p_away"], home, away), use_container_width=True)
left.caption(f"Mô hình: {res['model']} · Tỷ số có xác suất cao nhất trên toàn ma trận: {res['likeliest_score']}")
right.plotly_chart(charts.score_heatmap(res["score_matrix"], home, away), use_container_width=True)

with st.expander("Xem đặc trưng đầu vào của mô hình"):
    cols = [c for c in ["elo_diff", "diff_points5", "diff_goals_for5", "diff_goals_against5", "diff_ppg",
                        "position_diff", "home_elo", "away_elo", "home_form", "away_form"] if c in row]
    st.dataframe(row[cols].T.rename(columns={0: "giá trị"}), use_container_width=True)

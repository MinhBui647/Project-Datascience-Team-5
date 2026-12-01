import streamlit as st

from dash_utils import charts
from dash_utils.data_loader import load_predictions_test

st.title("✅ So sánh dự đoán với kết quả thực tế")

pred = load_predictions_test()
c1, c2 = st.columns(2)
seasons = c1.multiselect("Mùa", sorted(pred["season"].unique()), default=sorted(pred["season"].unique()))
teams = sorted(set(pred["home_team"]) | set(pred["away_team"]))
team = c2.selectbox("Lọc theo đội", ["(Tất cả)"] + teams)

d = pred[pred["season"].isin(seasons)]
if team != "(Tất cả)":
    d = d[(d["home_team"] == team) | (d["away_team"] == team)]
if d.empty:
    st.warning("Không có trận nào với bộ lọc này.")
    st.stop()

k1, k2, k3 = st.columns(3)
k1.metric("Số trận", len(d))
k2.metric("Đúng kết quả H/D/A", f"{d['correct'].mean():.1%}")
k3.metric("Đúng chính xác tỷ số", f"{d['exact_score'].mean():.1%}")

st.plotly_chart(charts.accuracy_by_season(d), use_container_width=True)
st.plotly_chart(charts.rolling_accuracy(d), use_container_width=True)
st.plotly_chart(charts.predicted_vs_actual_goals(d), use_container_width=True)

st.subheader("Chi tiết từng trận")
show = d[["date", "season", "home_team", "away_team", "p_home", "p_draw", "p_away",
          "pred_result", "true_result", "pred_score", "true_score", "correct"]].sort_values("date", ascending=False)
st.dataframe(show, use_container_width=True, hide_index=True,
             column_config={c: st.column_config.ProgressColumn(c, min_value=0, max_value=1, format="%.2f")
                            for c in ["p_home", "p_draw", "p_away"]})

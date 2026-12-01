import streamlit as st

from dash_utils import charts
from dash_utils.data_loader import all_teams, load_link, load_matches

st.title("🤝 Lịch sử đối đầu")

matches = load_matches()
teams = all_teams(matches)
c1, c2 = st.columns(2)
a = c1.selectbox("Đội A", teams, index=teams.index("Arsenal") if "Arsenal" in teams else 0)
b = c2.selectbox("Đội B", [t for t in teams if t != a])

m = charts.h2h_matches(matches, a, b)
if m.empty:
    st.warning("Hai đội chưa từng gặp nhau ở Premier League trong dữ liệu.")
    st.stop()

pairs = load_link("notable_pairs")
row = pairs[((pairs.team_a == a) & (pairs.team_b == b)) | ((pairs.team_a == b) & (pairs.team_b == a))]
if len(row):
    r = row.iloc[0]
    share_a = r.points_share_a if r.team_a == a else 1 - r.points_share_a
    k1, k2, k3 = st.columns(3)
    k1.metric("Số lần gặp", int(r.meetings))
    k2.metric(f"Tỷ lệ điểm của {a}", f"{share_a:.1%}")
    k3.metric("Độ chênh lệch (lopsidedness)", f"{r.lopsidedness:.2f}")

st.plotly_chart(charts.h2h_summary_bar(m, a, b), use_container_width=True)
st.plotly_chart(charts.h2h_timeline(m, a), use_container_width=True)
st.dataframe(m.drop(columns=["gd_a"]).sort_values("date", ascending=False), use_container_width=True, hide_index=True)

import streamlit as st

from dash_utils import charts
from dash_utils.data_loader import load_link

st.title("🕸️ Mạng lưới đối đầu các CLB (Link Analysis)")

nodes, edges = load_link("node_metrics_alltime"), load_link("edges_alltime")
by_season = load_link("node_metrics_by_season")

c1, c2 = st.columns([1, 3])
min_meet = c1.slider("Chỉ vẽ cạnh có số lần gặp ≥", 1, int(edges["meetings"].max()), 20)
focus = c2.multiselect("Làm nổi bật cạnh của đội", sorted(nodes["team"]))
st.plotly_chart(charts.network_figure(nodes, edges, min_meet, focus), use_container_width=True)

st.subheader("Top đội theo PageRank toàn thời gian")
st.dataframe(nodes.sort_values("pagerank_alltime", ascending=False).head(15), use_container_width=True, hide_index=True)

st.subheader("PageRank có phản ánh bảng xếp hạng?")
season = st.select_slider("Mùa", options=sorted(by_season["season"].unique()), value=sorted(by_season["season"].unique())[-2])
st.plotly_chart(charts.pagerank_vs_points(by_season, season), use_container_width=True)
st.caption("Điểm nằm gần đường chéo = PageRank xếp hạng giống bảng điểm.")

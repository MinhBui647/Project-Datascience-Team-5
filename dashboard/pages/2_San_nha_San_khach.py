import streamlit as st

from dash_utils import charts
from dash_utils.data_loader import all_teams, load_matches, team_matches

st.title("🏟️ Tỷ lệ thắng sân nhà / sân khách")

matches = load_matches()
st.plotly_chart(charts.league_hda_by_season(matches), use_container_width=True)
st.caption("Mùa 2020/21 đá không khán giả (COVID-19) → lợi thế sân nhà gần như biến mất.")

team = st.selectbox("Chọn đội", all_teams(matches), index=all_teams(matches).index("Arsenal")
                    if "Arsenal" in all_teams(matches) else 0)
t = team_matches(matches, team)
st.plotly_chart(charts.team_home_away_rates(t), use_container_width=True)
st.dataframe(charts.home_away_summary(t), use_container_width=True)

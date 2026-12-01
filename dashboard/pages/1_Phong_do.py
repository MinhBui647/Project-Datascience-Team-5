import streamlit as st

from dash_utils import charts
from dash_utils.data_loader import all_teams, latest_season_teams, load_features, load_matches, team_matches

st.title("📈 Phong độ đội bóng qua thời gian")

matches, features = load_matches(), load_features()
teams = all_teams(matches)
default = [t for t in ["Manchester City"] if t in teams] or latest_season_teams(matches)[:3]

c1, c2 = st.columns([3, 2])
picked = c1.multiselect("Chọn đội (tối đa 4)", teams, default=default, max_selections=4)
seasons = sorted(matches["season"].unique())
s_from, s_to = c2.select_slider("Khoảng mùa giải", options=seasons, value=(seasons[-6], seasons[-1]))

if not picked:
    st.info("Hãy chọn ít nhất một đội.")
    st.stop()

in_range = lambda d: d[(d["season"] >= s_from) & (d["season"] <= s_to)]  # noqa: E731
tm = {t: in_range(team_matches(matches, t)) for t in picked}

st.plotly_chart(charts.form_over_time(tm), use_container_width=True)
st.plotly_chart(charts.elo_over_time(in_range(features), picked), use_container_width=True)

st.subheader("Điểm tích lũy theo vòng")
team = st.selectbox("Đội", picked)
t = team_matches(matches, team)
team_seasons = sorted(t["season"].unique())
chosen = st.multiselect("So sánh các mùa", team_seasons, default=team_seasons[-3:], max_selections=4)
st.plotly_chart(charts.cumulative_points(t, chosen), use_container_width=True)

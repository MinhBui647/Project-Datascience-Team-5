"""Dashboard EPL — Thành viên 6 (Hồ Viết Mạnh) — Data Visualization.

Chạy từ THƯ MỤC GỐC của repo (sau khi đã chạy `python run_pipeline.py`):
    streamlit run dashboard/app.py
"""
import streamlit as st

st.set_page_config(page_title="EPL Dashboard — Team 5", page_icon="⚽", layout="wide")

nav = st.navigation({
    "Tổng quan": [st.Page("pages/0_Tong_quan.py", title="Tổng quan", icon="🏠", default=True)],
    "Phân tích dữ liệu": [
        st.Page("pages/1_Phong_do.py", title="Phong độ theo thời gian", icon="📈"),
        st.Page("pages/2_San_nha_San_khach.py", title="Sân nhà / Sân khách", icon="🏟️"),
        st.Page("pages/3_Doi_dau.py", title="Lịch sử đối đầu", icon="🤝"),
        st.Page("pages/4_Mang_luoi.py", title="Mạng lưới đội bóng", icon="🕸️"),
    ],
    "Dự đoán": [
        st.Page("pages/5_Du_doan.py", title="Dự đoán trận đấu", icon="🔮"),
        st.Page("pages/6_Du_doan_vs_Thuc_te.py", title="Dự đoán vs Thực tế", icon="✅"),
    ],
})
nav.run()

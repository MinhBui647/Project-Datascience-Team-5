import streamlit as st

from dash_utils.data_loader import load_matches, load_predictions_test, load_test_metrics


st.title("⚽ Dự đoán Ngoại Hạng Anh — Dashboard")
st.caption("Project Data Science Team 5 · Data Visualization")

matches = load_matches()
pred = load_predictions_test()

c1, c2, c3, c4 = st.columns(4)
c1.metric("Số trận lịch sử", f"{len(matches):,}")
c2.metric("Số mùa giải", matches["season"].nunique())
c3.metric("Trận trong tập Test", f"{len(pred):,}")
c4.metric("Dự đoán đúng H/D/A (Test)", f"{pred['correct'].mean():.1%}")

st.markdown("""
Chọn trang ở thanh bên trái:

| Trang | Nội dung |
|---|---|
| **1 · Phong độ** | Phong độ 5 trận, Elo, điểm tích lũy theo thời gian |
| **2 · Sân nhà / Sân khách** | Tỷ lệ thắng sân nhà/sân khách của giải và từng đội |
| **3 · Đối đầu** | Lịch sử đối đầu giữa 2 đội |
| **4 · Mạng lưới** | Đồ thị đối đầu từ Link Analysis |
| **5 · Dự đoán** | Chọn 2 đội → xác suất Thắng/Hòa/Thua và tỷ số dự đoán |
| **6 · Dự đoán vs Thực tế** | So sánh dự đoán của mô hình với kết quả thật |
""")

metrics = load_test_metrics()
if metrics is not None:
    st.subheader("Chỉ số các mô hình trên tập Test")
    st.dataframe(metrics.round(4), use_container_width=True, hide_index=True)

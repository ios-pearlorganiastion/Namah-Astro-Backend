import apiClient from "../Interceptor/apiClient";

export const getCoupons = async () => {
  const { data } = await apiClient.get("/admin/coupon/list");
  return data;
};

export const createCoupon = async (payload) => {
  const { data } = await apiClient.post("/admin/coupon/add", payload);
  return data;
};

export const updateCoupon = async (id, payload) => {
  const { data } = await apiClient.put(`/admin/coupon/update/${id}`, payload);
  return data;
};

export const deleteCoupon = async (id) => {
  const { data } = await apiClient.delete(`/admin/coupon/delete/${id}`);
  return data;
};

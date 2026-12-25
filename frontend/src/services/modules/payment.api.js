import axiosClient from '../axiosClient';

const paymentApi = {
  createVnpayUrl: bookingId => axiosClient.post(`/payment/vnpay/create/${bookingId}`),
  verifyReturn: async query => {
    const response = await fetch(`/payment/vnpay/return?${query}`);
    const data = await response.json();
    if (!response.ok) {
      const error = new Error(data.message || 'Không xác minh được thanh toán');
      error.response = { status: response.status, data };
      throw error;
    }
    return data;
  },
};

export default paymentApi;

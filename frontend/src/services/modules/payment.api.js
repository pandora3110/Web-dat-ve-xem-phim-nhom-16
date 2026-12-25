import axiosClient from '../axiosClient';

const paymentApi = {
  createVnpayUrl: bookingId => axiosClient.post(`/payment/vnpay/create/${bookingId}`),
  verifyReturn: query => axiosClient.get(`/payment/vnpay/return?${query}`),
};

export default paymentApi;

import api from './api';

export const walletService = {
  getWallet: async () => (await api.get('/wallet')).data,
  createDepositOrder: async (amount, groupId) =>
    (await api.post('/wallet/deposit/order', { amount, ...(groupId ? { groupId } : {}) })).data,
  verifyDeposit: async (payment) => (await api.post('/wallet/deposit/verify', payment)).data,
  withdrawFunds: async (amount, bankDetails) => (await api.post('/wallet/withdraw', { amount, bankDetails })).data,
  getTransactions: async () => (await api.get('/wallet/transactions')).data
};

import { useState, useEffect, useCallback } from 'react';
import { walletService } from '../services/walletService';
import { loadRazorpayCheckout } from '../services/paymentService';
import { useAuth } from './useAuth';

export const useWallet = () => {
  const { user } = useAuth();
  const [wallet, setWallet] = useState(null);
  const [transactions, setTransactions] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const fetchWallet = useCallback(async () => {
    try {
      setLoading(true); setError(null);
      const data = await walletService.getWallet();
      setWallet(data.wallet); setTransactions(data.recentTransactions || []);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load wallet');
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { fetchWallet(); }, [fetchWallet]);

  const deposit = async (amount, groupId) => {
    const { order } = await walletService.createDepositOrder(amount, groupId);
    const Razorpay = await loadRazorpayCheckout();
    return new Promise((resolve, reject) => {
      const checkout = new Razorpay({
        key: order.keyId,
        amount: order.amount,
        currency: order.currency,
        name: order.name,
        description: order.description,
        order_id: order.orderId,
        prefill: {
          ...(user?.name ? { name: user.name } : {}),
          ...(user?.email ? { email: user.email } : {}),
          ...(user?.phone ? { contact: user.phone } : {})
        },
        handler: async (response) => {
          try {
            const result = await walletService.verifyDeposit(response);
            if (!groupId) setWallet(result.wallet);
            await fetchWallet();
            resolve(result);
          } catch (err) { reject(err); }
        },
        modal: { ondismiss: () => reject(new Error('Payment was cancelled. No funds were added.')) },
        theme: { color: '#6d5dfc' }
      });
      checkout.on('payment.failed', (response) => {
        reject(new Error(response.error?.description || 'Payment failed. No funds were added.'));
      });
      checkout.open();
    });
  };

  const withdraw = async (amount, bankDetails) => {
    const res = await walletService.withdrawFunds(amount, bankDetails);
    setWallet(res.wallet); await fetchWallet(); return res;
  };

  return { wallet, balance: wallet?.totalBalance ?? wallet?.balance ?? 0,
    currency: wallet?.currency || 'INR', transactions, loading, error,
    refreshWallet: fetchWallet, deposit, withdraw };
};

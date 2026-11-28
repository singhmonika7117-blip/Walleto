import React, { createContext, useState, useEffect, useCallback, useContext } from 'react';
import { notificationService } from '../services/notificationService';
import { AuthContext } from './AuthContext';
import { useSocket } from '../hooks/useSocket';

export const NotificationContext = createContext();

const LiveApprovalNotifications = ({ onUpdate }) => {
  const { socket } = useSocket();

  useEffect(() => {
    const handleApprovalUpdate = (event) => {
      if (event.type === 'created' && document.hidden && 'Notification' in window && Notification.permission === 'granted') {
        const approval = event.approval;
        const notification = new Notification('New bill needs your vote', {
          body: `${approval?.title || 'A group expense'}${approval?.totalAmount ? ` · ${approval.totalAmount}` : ''}`
        });
        notification.onclick = () => {
          window.focus();
          window.location.assign('/approvals');
        };
      }
      onUpdate();
    };

    socket.on('expense_approval_updated', handleApprovalUpdate);
    return () => socket.off('expense_approval_updated', handleApprovalUpdate);
  }, [socket, onUpdate]);

  return null;
};

export const NotificationProvider = ({ children }) => {
  const { isAuthenticated, user } = useContext(AuthContext);
  const [pendingApprovals, setPendingApprovals] = useState([]);
  const [approvalHistory, setApprovalHistory] = useState([]);
  const [loading, setLoading] = useState(false);
  const [notificationPermission, setNotificationPermission] = useState(() =>
    typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'unsupported'
  );

  const fetchApprovals = useCallback(async () => {
    if (!isAuthenticated) return;
    try {
      setLoading(true);
      const [pendingRes, historyRes] = await Promise.all([
        notificationService.getPendingApprovals(),
        notificationService.getApprovalHistory()
      ]);
      setPendingApprovals(pendingRes.approvals || []);
      setApprovalHistory(historyRes.history || []);
    } catch (err) {
      console.error('Error fetching approvals:', err);
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated]);

  useEffect(() => {
    fetchApprovals();
  }, [fetchApprovals]);

  useEffect(() => {
    if (!isAuthenticated) return undefined;
    const intervalId = window.setInterval(fetchApprovals, 30000);
    return () => window.clearInterval(intervalId);
  }, [fetchApprovals, isAuthenticated]);

  const requestBrowserNotifications = useCallback(async () => {
    if (!('Notification' in window)) {
      setNotificationPermission('unsupported');
      return 'unsupported';
    }

    const permission = await Notification.requestPermission();
    setNotificationPermission(permission);
    return permission;
  }, []);

  const approve = async (approvalId) => {
    const res = await notificationService.approveExpense(approvalId);
    await fetchApprovals();
    return res;
  };

  const reject = async (approvalId, reason) => {
    const res = await notificationService.rejectExpense(approvalId, reason);
    await fetchApprovals();
    return res;
  };

  const unreadCount = pendingApprovals.filter((approval) => {
    if (approval.status !== 'VOTING') return false;
    return !approval.votes?.some((vote) =>
      (vote.userId?._id || vote.userId)?.toString() === user?._id?.toString()
    );
  }).length;

  return (
    <NotificationContext.Provider
      value={{
        pendingApprovals,
        approvalHistory,
        loading,
        unreadCount,
        notificationPermission,
        requestBrowserNotifications,
        fetchApprovals,
        approve,
        reject
      }}
    >
      {children}
      {isAuthenticated && <LiveApprovalNotifications onUpdate={fetchApprovals} />}
    </NotificationContext.Provider>
  );
};

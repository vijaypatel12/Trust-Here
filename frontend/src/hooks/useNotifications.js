import { useCallback, useMemo, useState } from 'react';
import { updateWhere } from '../utils/helpers';

const JUST_NOW_LABEL = 'Just now';

/**
 * @typedef {Object} PortalNotification
 * @property {string} id - Unique notification identifier.
 * @property {string} title - Short headline.
 * @property {string} message - Body text.
 * @property {string} time - Relative time label (e.g. `'3h ago'`).
 * @property {boolean} read - Whether the user has seen the notification.
 * @property {string} link - In-app route opened when the notification is clicked.
 */

/**
 * Notification feed state shared by every portal context: the list itself,
 * the unread count, and stable callbacks for adding and reading notifications.
 *
 * @param {PortalNotification[]} initialNotifications - Feed to start with.
 * @returns {{
 *   notifications: PortalNotification[],
 *   unreadCount: number,
 *   pushNotification: function({idPrefix: string, title: string, message: string, link: string}): void,
 *   markNotificationRead: function(string): void,
 *   markAllNotificationsRead: function(): void
 * }} Feed state and actions.
 */
export default function useNotifications(initialNotifications) {
  const [notifications, setNotifications] = useState(initialNotifications);

  /** Prepend a new unread notification stamped with the current time. */
  const pushNotification = useCallback(({ idPrefix, title, message, link }) => {
    const notification = {
      id: `${idPrefix}-${Date.now()}`,
      title,
      message,
      time: JUST_NOW_LABEL,
      read: false,
      link,
    };
    setNotifications((prev) => [notification, ...prev]);
  }, []);

  const markNotificationRead = useCallback((id) => {
    setNotifications((prev) => updateWhere(prev, (n) => n.id === id, { read: true }));
  }, []);

  const markAllNotificationsRead = useCallback(() => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
  }, []);

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications],
  );

  return {
    notifications,
    unreadCount,
    pushNotification,
    markNotificationRead,
    markAllNotificationsRead,
  };
}

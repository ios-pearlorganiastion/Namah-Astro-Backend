# In-App Notifications (Inbox): Frontend Integration Guide (Flutter)

This guide explains how to integrate the **In-App Notification Inbox** APIs (`/api/inbox`) in the Flutter app so users see a live unread bell badge and a notification history screen.

---

## 1. Backend API Contract

**Auth required:** `Authorization: Bearer <token>` (`user`, `partner`, or `pandit` token).
*(Guests and admins receive `403` — for guests, hide the unread count and prompt sign-in when tapping the bell.)*

| Method | Endpoint | Query / Body | Response | Purpose |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/inbox` | `?limit=20&before=<cursor>` | `{ success, data: [...], unreadCount, nextCursor }` | Fetch paginated inbox (newest first) |
| `GET` | `/api/inbox/unread-count` | - | `{ success, unreadCount }` | Fetch unread count for bell badge |
| `POST` | `/api/inbox/:id/read` | - | `{ success, unreadCount }` | Mark one notification as read |
| `POST` | `/api/inbox/read-all` | - | `{ success, unreadCount: 0 }` | Mark all notifications as read |
| `DELETE` | `/api/inbox/:id` | - | `{ success, unreadCount }` | Delete one notification |
| `DELETE` | `/api/inbox` | - | `{ success, unreadCount: 0 }` | Clear all notifications |

### Notification Item Shape
```json
{
  "_id": "66a1...",
  "title": "Swami Demo is live now!",
  "body": "Tap to join the live session.",
  "type": "live_schedule",
  "imageUrl": null,
  "data": {
    "type": "live_schedule",
    "event": "live_now",
    "scheduleId": "66a0...",
    "sessionId": "66a0..."
  },
  "isRead": false,
  "createdAt": "2026-12-16T08:30:00.000Z"
}
```

---

## 2. Step-by-Step Flutter Integration

### Step 1: Create `NotificationModel` (`notification_model.dart`)
```dart
class InboxNotificationModel {
  final String id;
  final String title;
  final String body;
  final String? type;
  final String? imageUrl;
  final Map<String, dynamic> data;
  final bool isRead;
  final DateTime createdAt;

  InboxNotificationModel({
    required this.id,
    required this.title,
    required this.body,
    this.type,
    this.imageUrl,
    required this.data,
    required this.isRead,
    required this.createdAt,
  });

  factory InboxNotificationModel.fromJson(Map<String, dynamic> json) {
    return InboxNotificationModel(
      id: json['_id'] ?? '',
      title: json['title'] ?? '',
      body: json['body'] ?? '',
      type: json['type'],
      imageUrl: json['imageUrl'],
      data: json['data'] is Map<String, dynamic> ? json['data'] : {},
      isRead: json['isRead'] ?? false,
      createdAt: DateTime.parse(json['createdAt']).toLocal(),
    );
  }
}
```

---

### Step 2: Create `NotificationRepository` (`notification_repository.dart`)
Replace any mock data with real API calls:
```dart
class InboxPageResult {
  final List<InboxNotificationModel> items;
  final int unreadCount;
  final String? nextCursor;
  InboxPageResult({required this.items, required this.unreadCount, this.nextCursor});
}

class NotificationRepository {
  final Dio dio;
  NotificationRepository(this.dio);

  Future<int> fetchUnreadCount() async {
    final res = await dio.get('/api/inbox/unread-count');
    return (res.data['unreadCount'] ?? 0) as int;
  }

  Future<InboxPageResult> fetchInbox({int limit = 20, String? before}) async {
    final res = await dio.get('/api/inbox', queryParameters: {
      'limit': limit,
      if (before != null && before.isNotEmpty) 'before': before,
    });
    final list = (res.data['data'] as List? ?? [])
        .map((e) => InboxNotificationModel.fromJson(e))
        .toList();
    return InboxPageResult(
      items: list,
      unreadCount: (res.data['unreadCount'] ?? 0) as int,
      nextCursor: res.data['nextCursor'],
    );
  }

  Future<int> markRead(String id) async {
    final res = await dio.post('/api/inbox/$id/read');
    return (res.data['unreadCount'] ?? 0) as int;
  }

  Future<void> markAllRead() => dio.post('/api/inbox/read-all');
  Future<int> deleteOne(String id) async {
    final res = await dio.delete('/api/inbox/$id');
    return (res.data['unreadCount'] ?? 0) as int;
  }
  Future<void> clearAll() => dio.delete('/api/inbox');
}
```

---

### Step 3: Add `InboxBadgeController` & Bell Widget (`notification_bell.dart`)
1. **Badge refresh rules:**
   - If the user is a **Guest**, keep `unreadCount = 0` and do not call `/api/inbox/unread-count`.
   - For signed-in users, call `fetchUnreadCount()` when Home opens (throttle to once every 30 seconds), when a foreground FCM push arrives, and when returning from the Notifications screen.
2. **Bell UI (`home_screen.dart`):**
   - Show a red badge when `unreadCount > 0` (cap display at `"99+"`).
   - On tap: if Guest → show Sign-In prompt; if signed in → navigate to `NotificationsScreen`.

---

### Step 4: Build the Notifications Screen (`notifications_screen.dart`)
1. **Load & Paginate:** Call `fetchInbox(limit: 20)` on open; load more on scroll using `before: nextCursor`; support pull-to-refresh.
2. **Group by Date:** Group items under **Today**, **Yesterday**, and **Earlier** headers using `createdAt`.
3. **Item Tile (`notification_tile.dart`):**
   - Show an unread dot/highlight when `!item.isRead`.
   - Support swipe-to-delete (`Dismissible` → `deleteOne(item.id)`).
4. **AppBar Menu:** Add **"Mark all as read"** (`markAllRead()`) and **"Clear all"** (`clearAll()`).
5. **Tap Navigation (`openFromData`):**
   - On tap: call `markRead(item.id)` (update badge immediately) and pass `item.data` to `NotificationService.openFromData(item.data)` so tapping an inbox item navigates to the exact same screen as tapping a push notification (e.g., `live_schedule`, `chat`, `live`).

---

## 3. Verification Checklist
- [ ] Signed-in user receives a push (e.g., admin broadcast or live reminder) → bell badge increments.
- [ ] Opening Notifications screen loads items grouped by Today / Yesterday / Earlier.
- [ ] Tapping an unread item marks it read, decrements the badge, and opens the target screen if `data` is present.
- [ ] Swipe delete, Mark all as read, and Clear all update both list and badge.
- [ ] Guest user sees no badge count, and tapping the bell opens the Sign-In prompt.

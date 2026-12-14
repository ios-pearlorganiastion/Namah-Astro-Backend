# Scheduled Live: Frontend Integration Guide (User App & Partner App)

This guide explains how to implement **Scheduled Live** in the **Flutter User App** and **React Native Partner App** to match the backend routes mounted at `/api/partner/live-schedule`, `/api/user/live-schedule`, and `/l/:id`.

---

## 1. Backend API Contract

### Partner Endpoints (`/api/partner/live-schedule`, Bearer `partner` token)
| Method | Endpoint | Body / Query | Purpose |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/partner/live-schedule` | `{ topic, scheduledAt, category, description, durationMins }` | Schedule a live (10 min to 30 days ahead, duration 15–240 mins, max 10 upcoming, no overlap) |
| `GET` | `/api/partner/live-schedule/mine` | - | Get partner's upcoming/live schedules + `serverTime` |
| `PATCH` | `/api/partner/live-schedule/:id` | `{ topic, scheduledAt, category, description, durationMins }` | Edit/reschedule while status is `scheduled` (notifies subscribers) |
| `DELETE` | `/api/partner/live-schedule/:id` | - | Cancel schedule (notifies subscribers) |
| `POST` | `/api/partner/live-schedule/:id/start` | `{ sessionId }` | Link active Agora `sessionId` from `/api/agora/start` (allowed from 15 min before `scheduledAt`) |
| `POST` | `/api/partner/live-schedule/:id/end` | - | Close schedule after Agora live ends |

### User & Guest Endpoints (`/api/user/live-schedule`)
| Method | Endpoint | Auth | Purpose |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/user/live-schedule?category=&limit=20` | `user` or `guest` token | List `scheduled` and `live` sessions |
| `GET` | `/api/user/live-schedule/:id` | `user` or `guest` token | Get single schedule details |
| `POST` | `/api/user/live-schedule/:id/remind` | `user` token only | Subscribe to 15-min reminder & live-now push (guests receive `403 GUEST_NOT_ALLOWED`) |
| `DELETE` | `/api/user/live-schedule/:id/remind` | `user` token only | Remove reminder |

### Public Share Page
- `GET /l/:id` — Public HTML page with Open Graph tags (for WhatsApp/Instagram/X previews) and store buttons.

---

## 2. Flutter User App — Step by Step

### Step 1: Create the `ScheduledLive` Model
Map fields returned by `GET /api/user/live-schedule`:
```dart
class ScheduledLiveModel {
  final String id;
  final String topic;
  final String? category;
  final String? description;
  final DateTime scheduledAt;
  final int durationMins;
  final String status; // "scheduled" | "live" | "ended" | "cancelled" | "missed"
  final String? sessionId;
  final String? shareUrl;
  final bool isReminded;
  final int reminderCount;
  final Map<String, dynamic>? partner; // fullName, profilePic, specialties, etc.

  ScheduledLiveModel({
    required this.id,
    required this.topic,
    this.category,
    this.description,
    required this.scheduledAt,
    required this.durationMins,
    required this.status,
    this.sessionId,
    this.shareUrl,
    required this.isReminded,
    required this.reminderCount,
    this.partner,
  });

  factory ScheduledLiveModel.fromJson(Map<String, dynamic> json) {
    return ScheduledLiveModel(
      id: json['_id'] ?? '',
      topic: json['topic'] ?? '',
      category: json['category'],
      description: json['description'],
      scheduledAt: DateTime.parse(json['scheduledAt']).toLocal(),
      durationMins: json['durationMins'] ?? 30,
      status: json['status'] ?? 'scheduled',
      sessionId: json['sessionId'],
      shareUrl: json['shareUrl'],
      isReminded: json['isReminded'] ?? false,
      reminderCount: json['reminderCount'] ?? 0,
      partner: json['partner'] is Map<String, dynamic> ? json['partner'] : null,
    );
  }
}
```

### Step 2: Build Repository Methods
```dart
Future<List<ScheduledLiveModel>> fetchUpcomingLives(Dio dio, {String? category, int limit = 20}) async {
  final res = await dio.get('/api/user/live-schedule', queryParameters: {
    if (category != null && category.isNotEmpty) 'category': category,
    'limit': limit,
  });
  final List list = res.data['data'] ?? [];
  return list.map((e) => ScheduledLiveModel.fromJson(e)).toList();
}

Future<void> toggleReminder(Dio dio, String scheduleId, bool remind) async {
  if (remind) {
    await dio.post('/api/user/live-schedule/$scheduleId/remind');
  } else {
    await dio.delete('/api/user/live-schedule/$scheduleId/remind');
  }
}
```

### Step 3: UI Integration on the Live Screen
1. Add an **Upcoming Lives** horizontal section (with **"See all"**) below the category filter chips on your Live screen.
2. **Card states:**
   - When `status == "scheduled"`: show date/time, host info, **Remind me** / **Reminded** toggle button, and **Share** button (`Share.share(item.shareUrl)`).
   - When `status == "live"` and `sessionId != null`: show **Join live** button that navigates directly into the existing Agora live viewer using `sessionId`.
3. **Guest Mode handling:** If a guest taps **Remind me**, the backend returns `403` with `code: "GUEST_NOT_ALLOWED"` — open your Sign-In prompt modal.

### Step 4: Handle Push Notification Taps
Backend sends FCM data payload with `type: "live_schedule"` and `event`: `"reminder"` | `"live_now"` | `"rescheduled"` | `"cancelled"`, plus `scheduleId` / `sessionId`.
- On notification tap in `notification_service.dart`:
  - If `event == "live_now"` and `sessionId` is present → open the Agora live viewer.
  - Otherwise → open the Upcoming Lives screen (or schedule detail).

---

## 3. React Native Partner App — Step by Step

### Step 1: Add Schedule API Client (`liveScheduleApi.ts`)
Create methods using the partner's Bearer token:
- `createSchedule(payload)` → `POST /api/partner/live-schedule`
- `getMySchedules()` → `GET /api/partner/live-schedule/mine`
- `updateSchedule(id, payload)` → `PATCH /api/partner/live-schedule/:id`
- `cancelSchedule(id)` → `DELETE /api/partner/live-schedule/:id`
- `linkSession(id, sessionId)` → `POST /api/partner/live-schedule/:id/start`
- `endSchedule(id)` → `POST /api/partner/live-schedule/:id/end`

### Step 2: Add "SCHEDULE A LIVE" Screen & Button
1. On the Partner **Live** screen, add a **SCHEDULE A LIVE** button and a **"Your scheduled lives"** list using `getMySchedules()`.
2. On the **Schedule Live** form:
   - Inputs: `topic`, `category`, `description`, `scheduledAt` (ISO string using `@react-native-community/datetimepicker`), `durationMins` (15–240).
   - Validate client-side that `scheduledAt` is at least 10 minutes in the future (server also enforces 10 min to 30 days, max 10 upcoming, no overlap).
3. On each scheduled item card:
   - Show **Edit**, **Cancel**, **Share** (`shareUrl`), and **Start live** (enabled from 15 minutes before `scheduledAt` using `serverTime` from `/mine`).

### Step 3: Link Existing Agora Live Flow (`active-live.tsx`)
1. When **Start live** is tapped on a schedule, navigate to the existing Agora live screen passing `{ scheduleId, topic, category }`.
2. Prefill `topic` and `category` in the setup sheet.
3. Right after `/api/agora/start` succeeds and returns `sessionId`, call `POST /api/partner/live-schedule/:id/start` with `{ sessionId }` (this switches the schedule to `live` and sends `"live_now"` pushes to reminded users).
4. When the partner ends the Agora live, call `POST /api/partner/live-schedule/:id/end` so the schedule closes and disappears from the user Upcoming Lives list.
5. When opened normally without `scheduleId`, `active-live.tsx` behaves identically to before.

---

## 4. Verification Checklist
- [ ] Approved partner schedules a live 20 minutes ahead → appears in `/api/partner/live-schedule/mine` and `/api/user/live-schedule`.
- [ ] Guest can view Upcoming Lives and share `/l/:id`, and tapping **Remind me** shows the Sign-In prompt (`403 GUEST_NOT_ALLOWED`).
- [ ] Signed-in user taps **Remind me** → receives 15-minute-before reminder push.
- [ ] Partner taps **Start live** within 15 min of start time → Agora starts and links `sessionId` → user card turns to **Join live** + `"live_now"` push arrives.
- [ ] Partner ends live → schedule closes and disappears from Upcoming Lives.
- [ ] Existing instant Agora live (without schedule) works identically to before.

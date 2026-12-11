# Spiritual Guru: Frontend Integration Guide

This guide explains how to integrate the **Spiritual Guru** module in the **User App**, **Partner App**, and **Admin Panel** to match the backend in `GURU_BACKEND.md`.

---

## 1. Backend Endpoints Summary

| Role / App | Method | Endpoint | Auth | Purpose |
| :--- | :--- | :--- | :--- | :--- |
| User / Guest | `GET` | `/api/user/gurus?search=&specialty=` | `user` or `guest` token | List approved, verified, active gurus (max 100) |
| User / Guest | `GET` | `/api/user/gurus/:id` | `user` or `guest` token | Get single guru profile |
| Partner | `POST` | `/api/partner/register` | `partner` token | Complete registration with `kind: "guru"` |
| Admin | `GET` | `/api/admin/gurus?page=1&limit=20&status=Pending` | `admin` token | List gurus for admin (`Pending \| Approved \| Rejected`) |
| Admin | `PATCH` | `/api/admin/gurus/:id/kind` | `admin` token | Switch a partner between `"guru"` and `"astrologer"` |

---

## 2. User App (Flutter) — Step by Step

### Step 1: Add the Guru Model
Each item returned by `GET /api/user/gurus` and `GET /api/user/gurus/:id` has:
```dart
class GuruModel {
  final String id;
  final String fullName;
  final String? profilePic;
  final String? city;
  final List<String> specialties;
  final List<String> languages;
  final dynamic experience;
  final String? qualification;
  final num minRate;
  final String? bio;
  final num averageRating;
  final int totalReviews;
  final String? firebaseUid;
  final bool allowChat;
  final bool allowAudioCalls;
  final bool allowVideoCalls;
  final String title;   // "Spiritual Guru"
  final bool isVerified;
  final String status;  // "ONLINE" | "BUSY" | "OFFLINE"

  GuruModel({
    required this.id,
    required this.fullName,
    this.profilePic,
    this.city,
    required this.specialties,
    required this.languages,
    this.experience,
    this.qualification,
    required this.minRate,
    this.bio,
    required this.averageRating,
    required this.totalReviews,
    this.firebaseUid,
    required this.allowChat,
    required this.allowAudioCalls,
    required this.allowVideoCalls,
    required this.title,
    required this.isVerified,
    required this.status,
  });

  factory GuruModel.fromJson(Map<String, dynamic> json) {
    return GuruModel(
      id: json['_id'] ?? '',
      fullName: json['fullName'] ?? '',
      profilePic: json['profilePic'],
      city: json['city'],
      specialties: List<String>.from(json['specialties'] ?? []),
      languages: List<String>.from(json['languages'] ?? []),
      experience: json['experience'],
      qualification: json['qualification'],
      minRate: json['minRate'] ?? 0,
      bio: json['bio'],
      averageRating: json['averageRating'] ?? 0,
      totalReviews: json['totalReviews'] ?? 0,
      firebaseUid: json['firebaseUid'],
      allowChat: json['allowChat'] ?? true,
      allowAudioCalls: json['allowAudioCalls'] ?? true,
      allowVideoCalls: json['allowVideoCalls'] ?? true,
      title: json['title'] ?? 'Spiritual Guru',
      isVerified: json['isVerified'] ?? true,
      status: json['status'] ?? 'OFFLINE',
    );
  }
}
```

### Step 2: Fetch & Filter Gurus
Both signed-in users and guests (`Authorization: Bearer <token>`) can call:
```dart
Future<List<GuruModel>> fetchGurus(
  Dio dio, {
  String? search,
  String? specialty,
}) async {
  final res = await dio.get(
    '/api/user/gurus',
    queryParameters: {
      if (search != null && search.trim().isNotEmpty) 'search': search.trim(),
      if (specialty != null && specialty.trim().isNotEmpty) 'specialty': specialty.trim(),
    },
  );
  final List list = res.data['data'] ?? [];
  return list.map((e) => GuruModel.fromJson(e)).toList();
}

Future<GuruModel> fetchGuruById(Dio dio, String guruId) async {
  final res = await dio.get('/api/user/gurus/$guruId');
  return GuruModel.fromJson(res.data['data']);
}
```

### Step 3: Add the "Gurus" Tab in Experts
- Under your **Experts** section, add a **Gurus** tab that calls `fetchGurus()`.
- Use `guru.status` (`"ONLINE"`, `"BUSY"`, `"OFFLINE"`) for the live badge and `guru.title` (`"Spiritual Guru"`) for the subtitle.
- Gurus do **not** appear in `/api/user/partners`, `/api/user/all-partners`, `/api/user/search-experts`, or `/api/partner/top-astrologers` because the backend filters them out automatically.

### Step 4: Reuse Chat / Call / Video Consultation Flow
- A Guru is a `Partner` document under the hood, so **Chat, Audio Call, and Video Call** use the exact same endpoints as Astrologers (passing `guru.id` as `partnerId`).
- Respect `guru.allowChat`, `guru.allowAudioCalls`, and `guru.allowVideoCalls` when enabling action buttons.
- **Guest guard:** Browsing gurus works in Guest Mode, but tapping Chat / Call / Video must prompt guests to sign in (and if called anyway, the backend returns `403 GUEST_NOT_ALLOWED`).

---

## 3. Partner App — Guru Registration

On the Partner registration flow:
1. Let the partner choose **Astrologer** or **Guru** (stored in state, e.g. `selectedKind = "guru"` or `"astrologer"`).
2. Complete OTP verification (`POST /api/partner/verify-otp`) as usual.
3. On profile completion (`POST /api/partner/register`, `multipart/form-data`), include `kind` in the form fields:
   ```dart
   formData.fields.add(MapEntry('kind', selectedKind)); // "guru" or "astrologer"
   ```
4. Once KYC and Admin approval are completed (`profileApprovalStatus: "Approved"` and `isVerified: true`), the Guru automatically appears in `GET /api/user/gurus`.

---

## 4. Admin Panel — Managing Gurus

1. **List Gurus:** Call `GET /api/admin/gurus?page=1&limit=20&status=Pending` (or `Approved` / `Rejected`, or omit `status` for all) using an `admin` token.
2. **Approve / Reject:** Use your existing partner approval flow (gurus also appear in the normal partner approval queue).
3. **Convert an Existing Partner to/from Guru:**
   Call `PATCH /api/admin/gurus/:id/kind` with JSON body:
   ```json
   {
     "kind": "guru"
   }
   ```
   (Send `"astrologer"` to switch them back.)

---

## 5. Verification Checklist
- [ ] Guest user and signed-in user can load `GET /api/user/gurus` and `GET /api/user/gurus/:id`.
- [ ] Search (`?search=...`) and specialty filter (`?specialty=...`) work on the Gurus tab.
- [ ] Approved gurus do **not** show up in the regular Astrologers list or Top Astrologers.
- [ ] Partner registering with `kind: "guru"` appears in `GET /api/admin/gurus?status=Pending`, and once approved appears in `GET /api/user/gurus`.
- [ ] Signed-in user can start chat/audio/video with a guru using the existing consultation flow; guest user gets the Sign-In prompt.

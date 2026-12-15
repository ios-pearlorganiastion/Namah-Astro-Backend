# Partner Photo Gallery: Frontend Integration Guide (User App & Partner App)

This guide explains how to integrate the **Partner Photo Gallery** feature in the **React Native Partner App** and **Flutter User App** to match the backend endpoints at `/api/partner/gallery` and existing profile endpoints.

---

## 1. Backend API Contract

### Partner Endpoints (`/api/partner/gallery`, Bearer `partner` token)
| Method | Endpoint | Request | Success Response | Notes |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/partner/gallery` | - | `200 { success: true, max: 8, data: [urls] }` | Returns partner's `additionalPhotos` |
| `POST` | `/api/partner/gallery` | `multipart/form-data`, field `photos` (1–4 files) | `201 { success: true, max: 8, data: [urls] }` | JPG/PNG/WEBP only, max 6 MB each; `409 GALLERY_FULL` over 8; rate limit 30 req/hr |
| `DELETE` | `/api/partner/gallery` | JSON `{ "url": "<photo url>" }` | `200 { success: true, max: 8, data: [urls] }` | Deletes only partner's own photo & cleans Cloudinary |

### User App Profile Endpoints (Already Returning `additionalPhotos`)
- **Astrologers:** `GET /api/user/all-partners` and `GET /api/partner/astrologerById/:id` already include `additionalPhotos`.
- **Gurus:** `GET /api/user/gurus` and `GET /api/user/gurus/:id` now include `additionalPhotos`.

---

## 2. React Native Partner App — Step by Step

### Step 1: Add Gallery API Client (`services/Apis/galleryApi.js`)
Use the partner's Bearer token:
- `getGallery()` → `GET /api/partner/gallery`
- `addGalleryPhotos(assets)` → `POST /api/partner/gallery` with `FormData`:
  - Append up to 4 selected images under the field name **`photos`** (`{ uri, name, type }`).
  - Compress/resize client-side to ~70% quality before uploading (backend also resizes via Cloudinary to max 1600px).
- `removeGalleryPhoto(url)` → `DELETE /api/partner/gallery` with JSON body `{ url }`.

### Step 2: Build the "My Gallery" Screen (`app/Screens/gallery/gallery.tsx`)
1. Load photos on mount via `getGallery()` and display a grid with a **count indicator (`X / 8`)**.
2. **Add Photos button:**
   - Disable or warn when `photos.length >= 8`.
   - Allow selecting up to `Math.min(4, 8 - photos.length)` images (JPG/PNG/WEBP).
   - Handle `409 GALLERY_FULL` and `400` validation errors (file > 6 MB or invalid image type) gracefully with user-friendly alerts.
3. **Remove Photo button:**
   - Confirm before deleting, call `removeGalleryPhoto(url)`, and update state with the returned `data` array.

### Step 3: Add Menu Entry in Profile (`app/Screens/profile/profile.tsx`)
- Add a **"My Gallery"** menu row navigating to the new Gallery screen.

---

## 3. Flutter User App — Step by Step

### Step 1: Add Cloudinary Thumbnail Helper (`gallery_image_url.dart`)
For Cloudinary URLs, insert `w_320,c_limit,q_auto,f_auto` after `/upload/` so profile strips load fast thumbnails, while tapping opens the full-resolution URL:
```dart
String galleryThumbUrl(String url) {
  if (!url.contains('res.cloudinary.com') || !url.contains('/upload/')) {
    return url;
  }
  return url.replaceFirst('/upload/', '/upload/w_320,c_limit,q_auto,f_auto/');
}
```

### Step 2: Update `GuruModel` (`guru_model.dart`)
Add `additionalPhotos` to `GuruModel`:
```dart
final List<String> additionalPhotos;
// In fromJson:
additionalPhotos: List<String>.from(json['additionalPhotos'] ?? []),
```

### Step 3: Build Reusable `PhotoGallerySection` Widget (`photo_gallery_section.dart`)
- If `photos.isEmpty`, render `SizedBox.shrink()`.
- Render a horizontal thumbnail strip using `galleryThumbUrl(url)`.
- On tap, open a full-screen swipeable (`PageView`) + zoomable (`InteractiveViewer`) gallery viewer with an index counter (e.g., `1 / 5`).

### Step 4: Display on Astrologer & Guru Profile Screens
- Add `PhotoGallerySection(photos: guru.additionalPhotos)` to `guru_profile_screen.dart`.
- Update `astrologer_profile_screen.dart` to use `galleryThumbUrl` for its gallery strip.

---

## 4. Verification Checklist
- [ ] Partner opens **Profile > My Gallery**, uploads 1–4 photos (`POST /api/partner/gallery`), and sees them immediately (`X / 8`).
- [ ] Uploading more than 8 total photos returns `409 GALLERY_FULL`.
- [ ] Uploading a non-image or file > 6 MB returns `400`.
- [ ] User opens the Astrologer or Guru profile (as User or Guest) and sees the Gallery strip, taps to swipe & zoom.
- [ ] Partner deletes a photo (`DELETE /api/partner/gallery`) → photo disappears from both Partner Gallery and User profile.

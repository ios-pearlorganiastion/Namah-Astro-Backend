# Partner Photo Gallery - Implementation Guide

Astrologers and gurus can add and remove profile photos from the partner app. Users see them in the **Gallery** section of the partner's profile.

## What already existed

- The Partner model already has `additionalPhotos` (photos added at registration, max 4).
- The user app already shows a Gallery on the astrologer profile from that field.

So the gallery reuses `additionalPhotos`. No new database field, no migration, and old photos appear automatically. The new parts are: add/remove after registration, a partner screen, and the gallery on the guru profile.

## Files

### Backend (new)
- `middleware/galleryUpload.js` - JPG/PNG/WEBP only, 6 MB each, up to 4 per request
- `controllers/Patner/partnerGallery.js`
- `routes/PatnerRoutes/partnerGalleryRoutes.js`
- `scripts/apply-gallery-patch.js`
- `tests/partnerGallery.test.js`

### Backend (patched by script)
- `app.js` - mounts `/api/partner/gallery` (before `/api/partner`)
- `controllers/User/guruController.js` - adds `additionalPhotos` to the public guru fields

Steps: copy the files, then run `node scripts/apply-gallery-patch.js --dry-run`, then without `--dry-run`. Backups use `.bak-gallery`; `--revert` undoes it. No new packages (multer and cloudinary are already used). Cloudinary env vars are already set for registration.

### Flutter user app
New:
- `lib/core/utils/gallery_image_url.dart` - builds small Cloudinary thumbnails (320px, auto quality and format)
- `lib/features/experts/widgets/photo_gallery_section.dart` - thumbnail strip plus a swipe and zoom viewer with a counter

Updated:
- `lib/data/models/guru_model.dart` - adds `additionalPhotos`
- `lib/features/experts/screens/guru_profile_screen.dart` - shows the Gallery section when photos exist
- `lib/features/experts/screens/astrologer_profile_screen.dart` - the gallery strip now uses thumbnails (BOM kept)

### Partner app
New:
- `services/Apis/galleryApi.js`
- `app/Screens/gallery/gallery.tsx` - grid with Add photos and remove, count out of 8

Updated:
- `app/Screens/profile/profile.tsx` - adds the "My Gallery" menu item (CRLF kept)

## API (partner token)

| Method | Path | Notes |
|---|---|---|
| GET | `/api/partner/gallery` | `{ data: [urls], max: 8 }` |
| POST | `/api/partner/gallery` | multipart, field `photos` (1-4 files); returns the full list; 409 `GALLERY_FULL` over 8 |
| DELETE | `/api/partner/gallery` | JSON `{ "url": "<photo url>" }`; only the owner's photos |

## Efficiency and safety
- Uploads are resized by Cloudinary to at most 1600px with automatic quality and format.
- The app sends photos at 70% quality; thumbnails are 320px, so the profile loads small images and only the full-screen view loads the larger one.
- Temp files are always deleted; if one upload fails the others are removed from Cloudinary; deleting a photo also removes it from Cloudinary.
- Maximum 8 photos is enforced atomically on the server. Uploads are rate limited (30 requests per hour per partner).
- Photos go live immediately, with no admin approval. Admin can still remove photos with the existing admin profile update (`additionalPhotos`).

## Test plan
1. Partner app: Profile > My Gallery > Add photos (select a few). Tiles appear.
2. User app: open that astrologer or guru profile. The Gallery strip shows the photos; tap to open, swipe and zoom.
3. Remove a photo in the partner app; it disappears from the user profile after refresh.
4. Try adding beyond 8, and a non-image file: both are refused with a message.
5. Existing registration, edit profile, live and chat flows are unchanged.

## Notes
- The list endpoints already return `additionalPhotos`, so no user-side API change was needed for astrologers.
- The Flutter and React Native code was not compiled here. The backend controller is tested with fakes (7 tests); the multer upload filter was not run because multer isn't installed in my sandbox, so test one real upload.
- Registration still keeps at most 4 photos; the new endpoints allow 8.

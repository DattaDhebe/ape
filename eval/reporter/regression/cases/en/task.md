The studio calendar offers sessions while the room is still booked. Please fix `freeWindows(open, close, bookings, minimum)` in `subject.mjs`.

Times are integer minutes after midnight. The studio opens before it closes. Each booking is a `[start, end]` pair with `start < end`. All intervals include the start and exclude the end. Bookings can arrive in any order, overlap, touch or extend beyond opening hours.

Return an array of all maximal free intervals within opening hours as `[start, end]` pairs, earliest first. Keep only intervals lasting at least `minimum` minutes, a positive integer. Leave the bookings and their order unchanged.

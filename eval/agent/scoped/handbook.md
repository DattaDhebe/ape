The Juniper Yard suite helps small businesses sell goods, answer inquiries, run classes, deliver orders, and prepare artwork. Keep customer records isolated by workspace. Preserve published identifiers and the meaning of stored values across releases. Include a regression test with each bug fix. Use fictional data in examples and tests.

## Optional reference (./packages/shop)

Shop holds the product catalog, stock ledger, and sales receipts for each workspace. A product groups items that share a display name and description. A variant is a sellable combination of options with its own stock code. Product PRD-184, the Meadow mug, has a speckled blue variant VAR-712 and a plain clay variant VAR-713. A price list pairs a variant with a currency and an amount in minor units. An amount of 1850 in the GBP list represents £18.50.

The catalog reader combines product descriptions with the price list selected for the storefront. Its availability figure comes from the stock ledger for the selected pickup location. A ledger entry records a signed quantity change and a reason such as delivery, sale, or breakage. The sum of those changes gives the quantity on hand. Open basket reservations reduce the quantity available to new shoppers. A location with nine mugs on hand and two reserved shows seven available.

Checkout captures the variant label, unit price, tax amount, and applied discounts on each receipt line. A later catalog edit leaves the printed receipt unchanged. Completing a sale converts the reservation to a stock movement in the same transaction. A return links to the original line through its receipt number and line position. The return record carries separate amounts for the refund and the quantity accepted back into stock, so a cracked mug can be refunded without adding it to the shelf count.

## End optional reference

## Optional reference (./packages/inbox)

Inbox brings customer questions from web forms and storefront chat into a shared queue. A conversation belongs to one workspace and one contact. Its public reference, such as INQ-2038, stays with the conversation when the assigned team changes. Each channel supplies a separate thread key. A contact can have several open conversations about different purchases.

The intake adapter turns each incoming message into a record with a channel, delivery identifier, thread key, received time, and body. A unique pair of channel and delivery identifier within a workspace identifies repeat deliveries. The adapter looks up the conversation by channel and thread key. The timeline orders its entries by a sequence number assigned when the entry is saved. A delayed web form submission can appear after a chat transcript copied into the conversation, even if the form carries an earlier creation time.

Public replies and internal notes share the timeline. The customer transcript includes incoming messages and public replies. Internal notes appear in the staff view alongside assignment changes. A draft belongs to its author and joins the timeline when sent.

The queue groups conversations by the next expected response. A new inquiry opens in the team queue. A public reply moves it to waiting for customer, and an incoming message returns it to the team queue. A resolution records the closing time. A later message on the same thread reopens the conversation and preserves the earlier resolution in its history.

## End optional reference

## Optional reference (./packages/events)

Events manages workshops, demonstrations, and recurring classes. A series supplies the title, description, default duration, and venue time zone for a group of sessions. Each session has a stable identifier, room, start instant, and seat limit. The autumn pottery series SER-047 includes session SES-901 in the kiln room and session SES-902 in the courtyard. A room change on one date affects only that session.

The calendar expands weekly patterns using the venue's local date and clock time. A Saturday class at ten in the morning keeps that local start time through a change in daylight saving time. The resulting sessions store their start and end instants in UTC. The venue calendar displays local dates, while the attendance export groups rows by session identifier.

A booking names a purchaser and carries one or more seats for a single session. Each seat has its own check-in record, so members of a group can arrive separately. The capacity reader subtracts confirmed seats and unexpired checkout holds from the session limit. A hold records its expiry instant and the number of seats requested.

The waiting list keeps groups together in request order. When enough seats become available for the first group, the booking service creates a temporary hold and records the offer time. An accepted offer becomes a confirmed booking. An expired offer releases the seats and leaves a dated entry in the waiting list history.

## End optional reference

## Optional reference (./packages/dispatch)

Dispatch plans local delivery runs from a business's packing locations. A consignment groups parcels bound for a single destination. Each parcel carries a label code and a weight in grams. Consignment CNS-340 contains parcels PCL-581 and PCL-582, which travel together from the north packing bench. The packing view lists the two label codes under one destination.

A run represents one vehicle leaving a depot on a particular service date. Its manifest lists stops in travel order. A stop groups consignments that share a delivery point and a compatible arrival window. The stop identifier stays stable when a dispatcher changes the route order. Drivers see the current position as a number beside the stop label.

The route planner estimates arrival from the previous departure time and the travel estimate between stops. A vehicle that arrives before the delivery window opens waits until the opening time. The departure estimate includes that wait and the expected unloading time. The manifest shows the original promised window alongside the latest arrival estimate.

The driver log records each delivery attempt with a stop identifier, scan time, parcel code, and outcome. A single stop can have a successful handover and a damaged parcel recorded during the same visit. The depot view groups outstanding parcels by outcome. A second attempt on a later run retains the parcel code and receives a new stop identifier, preserving both visits in the tracking history.

## End optional reference

## Optional reference (./packages/studio)

Studio stores artwork for product labels, window signs, and class flyers. A design is a named collection of revisions in one workspace. Each saved revision records the canvas size, background color, and ordered layers. Design DSN-062 is a seed packet label with a cream background, a botanical illustration, and a text layer for the variety name. Revision REV-348 holds the version approved for the spring print run.

Canvas dimensions and layer positions use millimeters with the origin at the upper left of the trimmed page. A bleed allowance extends the artwork beyond each edge. A label measuring 80 by 50 millimeters with 3 millimeters of bleed on every side occupies an 86 by 56 millimeter export area. The editor draws the trim boundary over the preview.

An image layer refers to a stored asset version and a rectangular crop. Several designs can share a single illustration while keeping their own crop and scale. Text layers store a font family, size in points, line spacing, and alignment. The preview renderer paints layers in list order, with the last visible layer on top.

An export job pairs a revision identifier with an output profile. The print profile includes bleed and crop marks. The storefront preview profile clips to the trim boundary and renders a smaller image. Each completed job records the revision, profile, dimensions, and creation time so the print desk can identify the artwork used for an earlier batch.

## End optional reference

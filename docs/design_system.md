# Supertime — Design System v1

## Philosophy

Supertime is not a productivity SaaS platform.
It is calm communication infrastructure for humans, creators, artists, thinkers and communities.

The interface should feel:

* calm
* breathable
* transparent
* emotionally warm
* intentional
* lightweight
* internet-native
* human-first

The design system should disappear into the background and allow:

* conversations
* people
* creator identities
* emotional interactions

…to become the focus.

---

# Core Design Principles

## 1. Invisible Interface

The UI should not scream for attention.
The interface acts as infrastructure.

Reduce:

* visual noise
* unnecessary borders
* heavy shadows
* gradients
* aggressive colors
* excessive UI chrome

---

## 2. Typography-led hierarchy

Hierarchy should come primarily from:

* spacing
* typography
* rhythm
* layout

Not from:

* colors
* giant cards
* decoration

---

## 3. Mobile-first always

All screens must be designed mobile-first.

Important:

* comfortable thumb reach
* large touch targets
* minimal cognitive load
* low visual density
* lightweight rendering

---

## 4. Calm interaction design

Avoid dopamine-driven UX.

No:

* aggressive notifications
* engagement traps
* endless feeds
* gamification overload
* attention-maximizing patterns

---

## 5. Creator individuality inside system consistency

The platform should feel coherent.

BUT:
creators should gradually be able to express individuality.

Think:
"custom rooms inside a shared architecture."

Not:
"every profile becomes a completely different website."

---

# Typography

## Direction

Modern humanist sans-serif.
Neutral but emotionally warm.

Typography should support humans — not dominate attention.

---

## Current Font Exploration

Preferred directions:

* Inter
* Satoshi
* Instrument Sans
* General Sans

Current system recommendation:

### Inter

with:

* larger spacing
* restrained weights
* minimal bold usage
* calm hierarchy

---

## Typography Scale

### Display

56 / 64
Used for landing hero.

### H1

40 / 48

### H2

32 / 40

### H3

24 / 32

### Body Large

18 / 30

### Body

16 / 26

### Caption

13 / 20

---

## Weight Usage

Use primarily:

* Regular
* Medium

Avoid excessive bold typography.

Typography should feel soft and breathable.

---

# Spacing System

Base spacing unit:

4
8
12
16
24
32
48
64
96

Whitespace is a core part of the visual identity.

---

# Color System

The platform should remain visually restrained.

## Core Palette

### Background

#F8F8F6

### Surface

#FFFFFF

### Primary Text

#111111

### Secondary Text

#6B6B6B

### Border

#E8E8E8

### Accent

#000000

---

## Important

Avoid highly saturated startup colors.

The platform should feel:

* neutral
* calm
* timeless
* soft

The PEOPLE and creator content should become the color of the platform.

---

# Radius System

Small
10px

Medium
18px

Large
28px

Use soft rounded corners.
Avoid overly playful radii.

---

# Shadow System

Minimal shadows.

Prefer:

* subtle borders
* tonal separation
* spacing

Instead of heavy floating cards.

---

# Core Components

## Buttons

### Primary Button

* black background
* white text
* medium weight
* rounded full or large radius

### Secondary Button

* transparent background
* subtle border

### Ghost Button

* text only
* low emphasis

Important:
Buttons should feel quiet and intentional.

---

## Cards

Cards should:

* feel lightweight
* avoid heavy outlines
* use spacing for structure
* breathe vertically

Avoid:

* dense dashboard cards
* enterprise SaaS styling

---

## Creator Cards

The creator card is the core object of the platform.

Every creator card should communicate:

* humanity
* personality
* emotional tone
* session intent
* warmth

Avoid:

* LinkedIn energy
* resume aesthetics
* over-optimization

Better:
"Late-night script practice"
than:
"Acting Consultant with 5 years experience"

---

# Navigation

Navigation should feel:

* lightweight
* calm
* invisible

Prefer:

* simple bottom tabs on mobile
* minimal labels
* low visual weight

---

# Motion

Motion should be subtle.

Avoid:

* flashy transitions
* overly animated interfaces
* attention-seeking motion

Use motion only to:

* reduce friction
* improve continuity
* create softness

---

# Creator Personalization System

## Philosophy

Creators should feel ownership.

But customization must remain inside the Supertime ecosystem.

Think:
Milkshake meets Are.na.

Structured freedom.

---

# Premium Creator Themes (Future)

Creators may eventually customize:

* accent color
* cover layout
* typography pairing
* background tone
* session presentation
* profile atmosphere

BUT:
Core layout structure remains system-consistent.

The platform should always feel like:
"Supertime"

Not fragmented mini websites.

---

# Creator Identity Layer

Potential future customization:

## Theme Presets

Examples:

* Film
* Minimal
* Poetry
* Music
* Darkroom
* Monochrome
* Archive
* Warm Paper

Each theme remains inside design system boundaries.

---

# Product Direction

Supertime is evolving toward:

* intentional communication
* creator interaction infrastructure
* realtime human presence
* calm internet experiences

Long-term:

* native realtime communication
* creator circles
* instant interactions
* token/recharge economies
* lightweight communication systems

But current focus:

* emotional clarity
* mobile-first UX
* simplicity
* creator discovery
* meaningful sessions

---

# Things To Avoid

Do NOT turn Supertime into:

* productivity SaaS
* LinkedIn clone
* freelancer marketplace
* dopamine social media app
* crypto-looking startup
* enterprise dashboard

Avoid:

* heavy gradients
* overdesigned interfaces
* excessive gamification
* fake startup energy
* engagement bait patterns

---

# Final Principle

Supertime should feel like:

"a calm place on the internet where meaningful human interaction can happen."

---

# Modern Component Toolkit & Micro-Libraries

A curated inventory of lightweight, headless, and accessible libraries approved for Supertime's UI architecture:

### 1. Sonner (`sonner`)
* **Creator:** Emil Kowalski
* **Role:** Lightweight, stacked toast notifications.
* **Supertime Application:** Real-time call rings, wallet credits ("+₹250 received"), connection status pings, and clipboard notifications.
* **Why it fits:** Extremely clean, unopinionated styling, native gestures, zero layout shift.
* **Install:** `npm install sonner`

### 2. Vaul (`vaul`)
* **Creator:** Emil Kowalski
* **Role:** Mobile-first unstyled drawer component with native iOS-like physics and drag-to-dismiss.
* **Supertime Application:** Mobile creator storefront actions, tipping drawer, hardware audio/video device picker, and TalkTime attendee drawers.
* **Why it fits:** Supports the "Mobile-first always" philosophy; transforms clunky desktop modals into fluid mobile sheets.
* **Install:** `npm install vaul`

### 3. cmdk (`cmdk`)
* **Creator:** Paco Coursey
* **Role:** Fast, unstyled command menu (Cmd+K).
* **Supertime Application:** Creator Studio "Cockpit" command bar — jump directly to Studio, toggle live availability, launch TalkTime, or search creators with keyboard shortcuts.
* **Why it fits:** Calm, invisible interface that stays out of the way until summoned. Powers the shadcn `<Command>` primitive.
* **Install:** `npm install cmdk`

### 4. Number Flow (`@number-flow/react`)
* **Creator:** Barvian
* **Role:** Accessible, physics-based animated transitions for numbers, currencies, and countdowns.
* **Supertime Application:**
  * Live online presence count (`1,420 online`) on landing page.
  * Real-time creator wallet earnings counters (`₹48,250`).
  * 30-second Supertalks countdown timer.
  * Crowdfunding campaign goal trackers (`/fundraise/[username]`).
* **Why it fits:** Seamless continuous digit roll without jerky DOM updates.
* **Install:** `npm install @number-flow/react`

### 5. ShitUI (`shitui.in`)
* **Source:** Open-source animated React UI component library / shadcn registry.
* **Role:** Copy-paste animated components and micro-interactions built with Tailwind CSS, TypeScript, and Motion (`motion/react` / `framer-motion`).
* **Supertime Application:** Kinetic action buttons, glow borders, interactive card states, and tactile switches for creator stages.
* **Why it fits:** Registry-based distribution via shadcn CLI (`npx shadcn@latest add https://shitui.in/r/[component-name].json`); 100% code ownership with zero runtime dependency lock-in.


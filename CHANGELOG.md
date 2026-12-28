## [1.53.1](https://github.com/reparteix/reparteix/compare/v1.53.0...v1.53.1) (2026-12-28)


### Bug Fixes

* **sync:** explain Android nearby devices permission when the direct channel fails ([1e04f77](https://github.com/reparteix/reparteix/commit/1e04f77a43339a2948f030a1c8329d26c3acd80a))

# [1.53.0](https://github.com/reparteix/reparteix/compare/v1.52.4...v1.53.0) (2026-12-28)


### Features

* add installable Reparteix CLI with WebRTC sync ([278bf23](https://github.com/reparteix/reparteix/commit/278bf23f92c49b39004edb8234eb35797fff071b))
* **cli:** replace Chromium with native Node WebRTC ([8e41223](https://github.com/reparteix/reparteix/commit/8e412235b16b8e1e5a34d1598ea176b6bc8be06d))

## [1.52.4](https://github.com/reparteix/reparteix/compare/v1.52.3...v1.52.4) (2026-12-28)


### Bug Fixes

* conserve monetary minor units in splits and settlements ([f3764b6](https://github.com/reparteix/reparteix/commit/f3764b6c3e67f84d34eac83af549ecfedaa68a1f))
* keep full precision in settlement controls ([6bf95d8](https://github.com/reparteix/reparteix/commit/6bf95d83d9d408dfcb904c9e9ae7e15e9f63745a))

## [1.52.3](https://github.com/reparteix/reparteix/compare/v1.52.2...v1.52.3) (2026-12-27)


### Bug Fixes

* show quick-start assistant only on first use ([49fd03c](https://github.com/reparteix/reparteix/commit/49fd03c90a11ffb59eb2db18d313828281463c3c))

## [1.52.2](https://github.com/reparteix/reparteix/compare/v1.52.1...v1.52.2) (2026-12-21)


### Bug Fixes

* recover cleanly from QR sync failures ([99dbd4f](https://github.com/reparteix/reparteix/commit/99dbd4f7b30c8e1926bb5806dbccaea92853ee4f))

## [1.52.1](https://github.com/reparteix/reparteix/compare/v1.52.0...v1.52.1) (2026-12-20)


### Bug Fixes

* align app branding with the Reparteix landing ([91f8164](https://github.com/reparteix/reparteix/commit/91f8164b22b18cdd7223a5611e4af12913b99905))
* complete the accessibility and visual consistency audit ([f5d7fd5](https://github.com/reparteix/reparteix/commit/f5d7fd50177d0080a53064eeeb946c3c98db5ae1))
* improve payment contrast and form labels ([73416bd](https://github.com/reparteix/reparteix/commit/73416bd0102bd218e80584016c170dcd401adcff))
* unify primary actions and define the shared brand theme ([f62c6c8](https://github.com/reparteix/reparteix/commit/f62c6c80b9678c73cf77ffdd1b31579f660a98cc))

# [1.52.0](https://github.com/reparteix/reparteix/compare/v1.51.4...v1.52.0) (2026-12-20)


### Features

* add settlement haptics and archive and sync feedback ([644a901](https://github.com/reparteix/reparteix/commit/644a901b68136174b95b0f981e55c6e0b03abf2a))
* animate payment deletion and editing feedback ([697b3ed](https://github.com/reparteix/reparteix/commit/697b3ed1c57aaedbf70df94e25454f3840f4850a))
* animate payment settlements and celebrate a balanced group ([0dd743b](https://github.com/reparteix/reparteix/commit/0dd743b214959c01a4e2420d19b3f1375a714d62))
* show feedback when expenses change ([b0723d7](https://github.com/reparteix/reparteix/commit/b0723d7dbbe60c58c2cdeddf4fa43a5812eea776))
* visualize expense shares and highlight updated balances ([fa8ab22](https://github.com/reparteix/reparteix/commit/fa8ab225da35f026fd9dd9cbbc6f95d0a59e5054))

## [1.51.4](https://github.com/reparteix/reparteix/compare/v1.51.3...v1.51.4) (2026-06-25)


### Bug Fixes

* align startup splash with system theme ([bedcf74](https://github.com/reparteix/reparteix/commit/bedcf747baf58c4fe85a9310db364525aabac197))
* respect system theme during startup splash ([eab09f3](https://github.com/reparteix/reparteix/commit/eab09f308c0cca84785a76885adc8e832595c7f6))

## [1.51.3](https://github.com/reparteix/reparteix/compare/v1.51.2...v1.51.3) (2026-06-07)


### Bug Fixes

* highlight newly added expense ([6fcaa46](https://github.com/reparteix/reparteix/commit/6fcaa4673e5897c2837794d3088a7f0aa760ef83))
* order same-day expenses by creation time ([9a3abb1](https://github.com/reparteix/reparteix/commit/9a3abb17e45309fe9df3424ed35b1f28f2a2efc4))

## [1.51.2](https://github.com/reparteix/reparteix/compare/v1.51.1...v1.51.2) (2026-05-02)


### Bug Fixes

* improve sync progress and completion state ([891c934](https://github.com/reparteix/reparteix/commit/891c9341d110e4920c03e09cab5cd81c83e21e58))
* reset peer state before sync fallback ([49205fa](https://github.com/reparteix/reparteix/commit/49205fa9fe35ca03a515d3f9e51a8f3aac165458))
* satisfy sync progress lint ([002d6f4](https://github.com/reparteix/reparteix/commit/002d6f40cd509b4f6d5f153754cb4aadde95019d))

## [1.51.1](https://github.com/reparteix/reparteix/compare/v1.51.0...v1.51.1) (2026-04-27)


### Bug Fixes

* allow deleting expenses ([#179](https://github.com/reparteix/reparteix/issues/179)) ([535872b](https://github.com/reparteix/reparteix/commit/535872bd78340b354341bd0ed88b8a41d5c26cea))

# [1.51.0](https://github.com/reparteix/reparteix/compare/v1.50.0...v1.51.0) (2026-04-27)


### Features

* localize numeric formatting ([#177](https://github.com/reparteix/reparteix/issues/177)) ([7b229ae](https://github.com/reparteix/reparteix/commit/7b229ae3c88c1b0fd8bf26feac75682b4487cc56))

# [1.50.0](https://github.com/reparteix/reparteix/compare/v1.49.2...v1.50.0) (2026-04-26)


### Features

* duplicate groups as a starting point ([#173](https://github.com/reparteix/reparteix/issues/173)) ([99941c6](https://github.com/reparteix/reparteix/commit/99941c65170fef7cb4c0cff9f981756635111cd5))

## [1.49.2](https://github.com/reparteix/reparteix/compare/v1.49.1...v1.49.2) (2026-04-26)


### Bug Fixes

* restore group deletion from settings ([#175](https://github.com/reparteix/reparteix/issues/175)) ([c90531a](https://github.com/reparteix/reparteix/commit/c90531ab1629fb49d666e0c1f63f58fbf74db339))

## [1.49.1](https://github.com/reparteix/reparteix/compare/v1.49.0...v1.49.1) (2026-04-26)


### Bug Fixes

* avoid echoing newly imported sync data ([c51dafc](https://github.com/reparteix/reparteix/commit/c51dafc78622e72f2c6dce93c883f74593fe55be))
* complete sync when no-data races with ack ([c95d242](https://github.com/reparteix/reparteix/commit/c95d2423734686b728cbf536bac330167104b46b))
* treat completed sync disconnect as success ([b91f03d](https://github.com/reparteix/reparteix/commit/b91f03ddac85c0a6f9f8a1a1971e5197bdcb1d6d))

# [1.49.0](https://github.com/reparteix/reparteix/compare/v1.48.0...v1.49.0) (2026-04-26)


### Features

* refine group list actions ([fe8f8a9](https://github.com/reparteix/reparteix/commit/fe8f8a98eed7f457a0e70d3b0fb4d86e560cb47d))

# [1.48.0](https://github.com/reparteix/reparteix/compare/v1.47.1...v1.48.0) (2026-04-24)


### Features

* show activity origin in history UI ([7c072c1](https://github.com/reparteix/reparteix/commit/7c072c1e8595eb5e529fdb6504a358ccedecba58))

## [1.47.1](https://github.com/reparteix/reparteix/compare/v1.47.0...v1.47.1) (2026-04-24)


### Bug Fixes

* apply theme hook from app root ([0aca6c7](https://github.com/reparteix/reparteix/commit/0aca6c7a9de5ec86658803a1426015e9197a19d6))
* harden system theme sync ([576a784](https://github.com/reparteix/reparteix/commit/576a784e9b7988badbabf15b94a03a4ca7dbf191))
* make system theme follow OS preference ([8b6bfb1](https://github.com/reparteix/reparteix/commit/8b6bfb151b5041cd0e1c94d6d246e5f6c7bc487e))

# [1.47.0](https://github.com/reparteix/reparteix/compare/v1.46.0...v1.47.0) (2026-04-24)


### Features

* personalize footer with Emporda and GitHub link ([15ba949](https://github.com/reparteix/reparteix/commit/15ba94988e95a25b7e48165bf2846935da9ac465))

# [1.46.0](https://github.com/reparteix/reparteix/compare/v1.45.0...v1.46.0) (2026-04-23)


### Bug Fixes

* harden device identity handling ([a22fedf](https://github.com/reparteix/reparteix/commit/a22fedf99d9ebed1760d4cb9e9e83ab542d0a145))
* offset preferences badge ([53a5c36](https://github.com/reparteix/reparteix/commit/53a5c368d24a2232df6e260c052c00e1caf9aa55))
* present device id as readonly text ([4f5cc43](https://github.com/reparteix/reparteix/commit/4f5cc439f7edd2ccaa297d65ff72eb31d2bc7f43))
* sync preferences pending state ([d273496](https://github.com/reparteix/reparteix/commit/d27349680ac5199dedb50a30bdc344db25ddabd3))
* update pending device setup state live ([285093b](https://github.com/reparteix/reparteix/commit/285093b54ae3411e2adfcf2c2701fe4ea0b58222))


### Features

* add local device identity substrate ([ab37fb1](https://github.com/reparteix/reparteix/commit/ab37fb1a093f9096ebbcd4d74ebfb0eb9782decd))

# [1.45.0](https://github.com/reparteix/reparteix/compare/v1.44.0...v1.45.0) (2026-04-23)


### Bug Fixes

* improve expense actions accessibility ([3685d50](https://github.com/reparteix/reparteix/commit/3685d500250fed9c7bbca6126bcfb20d5878db20))
* remove duplicate expense handler ([c3e1f97](https://github.com/reparteix/reparteix/commit/c3e1f97e6922be3c0ef583289bef2fbc2999bdb8))


### Features

* add expense duplication flow ([4e29722](https://github.com/reparteix/reparteix/commit/4e297229e5df6801a9dc4392b19206a83d95729d))
* move expense card actions into overflow menu ([6379249](https://github.com/reparteix/reparteix/commit/6379249d155011b00f91de274e9f132ae40e94a1))

# [1.44.0](https://github.com/reparteix/reparteix/compare/v1.43.0...v1.44.0) (2026-04-23)


### Bug Fixes

* add soft gray sync modal surface ([475de3b](https://github.com/reparteix/reparteix/commit/475de3b064cea97ae21d656edab692402f784bab))
* center sync handoff mobile layout ([064d8b1](https://github.com/reparteix/reparteix/commit/064d8b16d00c3639a7b09f773cd9471ab9325b7f))
* clarify sync setup hierarchy ([f73b223](https://github.com/reparteix/reparteix/commit/f73b2232b4d7c50ff0645dc60d21e83f6862a723))
* compact active sync card for mobile ([d519be3](https://github.com/reparteix/reparteix/commit/d519be341e5ff57c6f15eb63cc9336d336b59aa9))
* compact sync handoff layout ([b051bac](https://github.com/reparteix/reparteix/commit/b051bac63e3f8944b0ae7889c60989a7f1f6e054))
* match sync handoff mockup more literally ([4f78608](https://github.com/reparteix/reparteix/commit/4f78608364148c82139ff019e8e16287429e9d7c))
* simplify sync handoff surfaces ([779a04b](https://github.com/reparteix/reparteix/commit/779a04b42c141099bbffbd7482ea59f7d6b6a2ab))
* simplify sync setup screen surfaces ([3b3ba46](https://github.com/reparteix/reparteix/commit/3b3ba467a9f19d27469a30cd0c1989f66b55dd41))
* use single sync handoff background surface ([bda18f1](https://github.com/reparteix/reparteix/commit/bda18f1817d9ac146d834f86171bf2af52e2d6b8))


### Features

* add activity cue to sync waiting state ([b44a341](https://github.com/reparteix/reparteix/commit/b44a341df6cd0d5a33b65b43e0622a1beb795d74))
* redesign group sync share flow ([f40bb19](https://github.com/reparteix/reparteix/commit/f40bb19a17712d14de47104eb1738ac904970b0c))

# [1.43.0](https://github.com/reparteix/reparteix/compare/v1.42.0...v1.43.0) (2026-04-22)


### Bug Fixes

* make sync entry clearer ([1cc86e9](https://github.com/reparteix/reparteix/commit/1cc86e9dc39f3ac6709a7f80d19ab8d880954af6))
* make sync entry explicit ([f4a626d](https://github.com/reparteix/reparteix/commit/f4a626d9ba8419bafabda4473ab7bead6090c6f0))
* use clearer handoff icon ([c7e6e6f](https://github.com/reparteix/reparteix/commit/c7e6e6f396d1b5fcf22772a21f37e76d3f6e727d))
* use outbound handoff icon ([89606c1](https://github.com/reparteix/reparteix/commit/89606c1a1d7ab92b7e81822989758da60a276724))
* use share icon for sync handoff ([e625387](https://github.com/reparteix/reparteix/commit/e6253872ff52e2798767b9c47ec8c32bb483166d))


### Features

* clarify sync handoff iconography ([febcd19](https://github.com/reparteix/reparteix/commit/febcd19eb60260e0872d8d5912a52e4dcfab3c4d))

# [1.42.0](https://github.com/reparteix/reparteix/compare/v1.41.0...v1.42.0) (2026-04-22)


### Bug Fixes

* make qr fill its container ([0399ef7](https://github.com/reparteix/reparteix/commit/0399ef7bd4666b36e89638b653c40b2b5ca40782))


### Features

* add link and qr sync handoff ui ([f021f05](https://github.com/reparteix/reparteix/commit/f021f055e1fe0134a60c9f18400d09521b16514c))
* use real qr for sync handoff ([b6c0bb1](https://github.com/reparteix/reparteix/commit/b6c0bb120fbaf1c6cf8508d04e8d58599eb788ea))

# [1.41.0](https://github.com/reparteix/reparteix/compare/v1.40.0...v1.41.0) (2026-04-18)


### Features

* add activity log foundation ([#147](https://github.com/reparteix/reparteix/issues/147)) ([f6456b8](https://github.com/reparteix/reparteix/commit/f6456b8cc19730866c90c4a12d1ca1b7df6c8d03))

# [1.40.0](https://github.com/reparteix/reparteix/compare/v1.39.0...v1.40.0) (2026-04-18)


### Bug Fixes

* complete sync when peer has no return payload ([f45242c](https://github.com/reparteix/reparteix/commit/f45242c7d386d6eeb9f0c2a5cb996fa668bd3193))
* isolate sync ack state per peer ([a510fb9](https://github.com/reparteix/reparteix/commit/a510fb996a66ecb958a70b9dc3be190804a19c82))
* pluralize sync conflict entities correctly ([bdc51b2](https://github.com/reparteix/reparteix/commit/bdc51b2f7cc0d888923b6d93690d4544400311e1))
* tighten sync ack completion semantics ([1230b0c](https://github.com/reparteix/reparteix/commit/1230b0cfb0e1eb79f963b1d1543ac6e821326f9c))


### Features

* make sync conflicts more explicit ([2a98d64](https://github.com/reparteix/reparteix/commit/2a98d6430b3773f03c15adb7b57a240037b04623))

# [1.39.0](https://github.com/reparteix/reparteix/compare/v1.38.0...v1.39.0) (2026-04-18)


### Features

* align onboarding copy with positioning ([0b1f73b](https://github.com/reparteix/reparteix/commit/0b1f73bcd2acc21443beb6ce2e2f47240b100c57))

# [1.38.0](https://github.com/reparteix/reparteix/compare/v1.37.0...v1.38.0) (2026-04-17)


### Bug Fixes

* align receipt naming and state type ([f3ef1b0](https://github.com/reparteix/reparteix/commit/f3ef1b0717f151ea9da3bddb9cbbc2905c1ddbd7))
* cancel stale receipt loads on remove ([7a5ee47](https://github.com/reparteix/reparteix/commit/7a5ee4700bd2125936d5673bb0ad75fb06704ae6))


### Features

* make receipts more visible and contextual ([e2540bd](https://github.com/reparteix/reparteix/commit/e2540bdd8caaad77f2d98cabba5268d1c7571ebf))

# [1.37.0](https://github.com/reparteix/reparteix/compare/v1.36.0...v1.37.0) (2026-04-17)


### Bug Fixes

* harden receipt compression review follow-ups ([63c6f55](https://github.com/reparteix/reparteix/commit/63c6f55a9c7ca82b214a90ed1497f7291a155472))
* harden receipt image compression flow ([7d6444c](https://github.com/reparteix/reparteix/commit/7d6444c8a41f92bc61d4fa91e84098f7a4fe5def))


### Features

* compress receipt images before storing ([b085b78](https://github.com/reparteix/reparteix/commit/b085b781949b34f856f7199889dcebc6bcbff6fe))

# [1.36.0](https://github.com/reparteix/reparteix/compare/v1.35.0...v1.36.0) (2026-04-17)


### Bug Fixes

* always allow closing sync modal via close button ([3a59823](https://github.com/reparteix/reparteix/commit/3a598235b3272c19141fcd1b713029f0575eef7d))
* correct sync step progress states ([2143298](https://github.com/reparteix/reparteix/commit/21432981b75c0699777c996ba41a73e8b11b40ad))


### Features

* clarify sync onboarding and progress guidance ([9311c8d](https://github.com/reparteix/reparteix/commit/9311c8d47c969f61974b41855522ffa5588bf3ce))

# [1.35.0](https://github.com/reparteix/reparteix/compare/v1.34.0...v1.35.0) (2026-04-17)


### Features

* improve settlement action flow in balances view ([#138](https://github.com/reparteix/reparteix/issues/138)) ([8791d0b](https://github.com/reparteix/reparteix/commit/8791d0b227f6be9240b48d35a7d93f7793ad191a))

# [1.34.0](https://github.com/reparteix/reparteix/compare/v1.33.0...v1.34.0) (2026-04-17)


### Features

* improve first-group activation empty state ([#137](https://github.com/reparteix/reparteix/issues/137)) ([c861401](https://github.com/reparteix/reparteix/commit/c8614010094021c3f82c18fe0db7bde19ec38994))

# [1.33.0](https://github.com/reparteix/reparteix/compare/v1.32.0...v1.33.0) (2026-04-17)


### Bug Fixes

* clear preferences status timers safely ([f8687f0](https://github.com/reparteix/reparteix/commit/f8687f0de998debeb0d7729a7581743a50c5911e))


### Features

* add preferences page for theme and sync settings ([5bc8c05](https://github.com/reparteix/reparteix/commit/5bc8c05021b8f9ab470f20d6127d198cdbccc52c))

# [1.32.0](https://github.com/reparteix/reparteix/compare/v1.31.3...v1.32.0) (2026-04-16)


### Bug Fixes

* address Copilot review on sync CTA copy and hover state ([6ef5e26](https://github.com/reparteix/reparteix/commit/6ef5e26ac4751d297d2b098864ba36bbafe8b2d3))
* address review feedback on sync sheet behavior ([aa1fb7f](https://github.com/reparteix/reparteix/commit/aa1fb7f3d2844e3265841a449f17b2090b262ec3))
* keep sync modal hook order stable ([5832002](https://github.com/reparteix/reparteix/commit/58320025aefe23ac539a1be9142b28f820e1858f))


### Features

* open sync flow directly from group detail ([07977cd](https://github.com/reparteix/reparteix/commit/07977cd7cd924fce88abad7f7d4d4d2050e1fb83))
* surface sync entry point from group detail ([257a471](https://github.com/reparteix/reparteix/commit/257a4715468c1a21980b7f74fb3bd7633837dffe))

## [1.31.3](https://github.com/reparteix/reparteix/compare/v1.31.2...v1.31.3) (2026-04-16)


### Bug Fixes

* keep group cards aligned with long names on mobile ([#134](https://github.com/reparteix/reparteix/issues/134)) ([7241589](https://github.com/reparteix/reparteix/commit/724158934ecd927bb14f303bdf0acd42c7430517))

## [1.31.2](https://github.com/reparteix/reparteix/compare/v1.31.1...v1.31.2) (2026-04-16)


### Bug Fixes

* avoid false successful PR previews ([d64863e](https://github.com/reparteix/reparteix/commit/d64863e4857fcb7be7217baf5a1610a9ba82413a))
* wait for staging push before preview signal ([ea417ad](https://github.com/reparteix/reparteix/commit/ea417ad5450deaf173ab14a03265e74c7a051eb2))

## [1.31.1](https://github.com/reparteix/reparteix/compare/v1.31.0...v1.31.1) (2026-04-15)


### Bug Fixes

* clarify sync transfer progress and interruptions ([3c0816e](https://github.com/reparteix/reparteix/commit/3c0816ee32bd4ae74989da5e9a6af3807646d94c))

# [1.31.0](https://github.com/reparteix/reparteix/compare/v1.30.2...v1.31.0) (2026-04-15)


### Features

* share payment reminders from balances ([#115](https://github.com/reparteix/reparteix/issues/115)) ([bf58a04](https://github.com/reparteix/reparteix/commit/bf58a04275512d16baac84113b5b13bdb0130d12))

## [1.30.2](https://github.com/reparteix/reparteix/compare/v1.30.1...v1.30.2) (2026-04-13)


### Bug Fixes

* chunk large sync payloads ([44d0ac3](https://github.com/reparteix/reparteix/commit/44d0ac39e4ed55012fbe17fd970d8a2d559ebdb5))
* harden chunked sync transport ([975e90c](https://github.com/reparteix/reparteix/commit/975e90cb7ce48051074b0dd37b0ae4f7f707a234))
* reduce sync chunk size for JSON channel ([e5c84d7](https://github.com/reparteix/reparteix/commit/e5c84d7a943863f33bd2d331c365a4052eb1e09b))

## [1.30.1](https://github.com/reparteix/reparteix/compare/v1.30.0...v1.30.1) (2026-04-13)


### Bug Fixes

* make preview deploy and cleanup triggers explicit ([9b75735](https://github.com/reparteix/reparteix/commit/9b75735143fdfa64da1aaad1cb8035bcbdc66772))

# [1.30.0](https://github.com/reparteix/reparteix/compare/v1.29.1...v1.30.0) (2026-04-13)


### Bug Fixes

* handle share cancellation and clipboard feedback ([7dd4e43](https://github.com/reparteix/reparteix/commit/7dd4e437dea5aed221b5c990765b0d7bda1e885c))
* resolve lint issues in share target flow ([bdf570c](https://github.com/reparteix/reparteix/commit/bdf570c38fb9838cf16e392f00a438cf2e7f7151))


### Features

* add native PWA sharing and share target ([d9df068](https://github.com/reparteix/reparteix/commit/d9df0689925e344539f058d3c1158b5e09786cf2))

## [1.29.1](https://github.com/reparteix/reparteix/compare/v1.29.0...v1.29.1) (2026-04-13)


### Performance Improvements

* lazy-load routes and sync UI ([a9807f9](https://github.com/reparteix/reparteix/commit/a9807f97bdbd4a3d457bab25bf14cb2307658144))

# [1.29.0](https://github.com/reparteix/reparteix/compare/v1.28.2...v1.29.0) (2026-04-12)


### Features

* production-ready P2P sync — WebRTC + PeerJS + app-level encryption + shareable sync URLs ([#100](https://github.com/reparteix/reparteix/issues/100)) ([e72bcfd](https://github.com/reparteix/reparteix/commit/e72bcfd4bcf6402e0545d52328f87ff059127ca4))

## [1.28.2](https://github.com/reparteix/reparteix/compare/v1.28.1...v1.28.2) (2026-04-10)


### Bug Fixes

* always clean preview when PR closes ([70a7ba4](https://github.com/reparteix/reparteix/commit/70a7ba494d053ba249bd09a76f3c8f63aa604015))

## [1.28.1](https://github.com/reparteix/reparteix/compare/v1.28.0...v1.28.1) (2026-04-10)


### Reverts

* Revert "feat: Liquidació 1-click per període ([#102](https://github.com/reparteix/reparteix/issues/102))" ([866c15a](https://github.com/reparteix/reparteix/commit/866c15abf01d7194234dae15f8ef8133dbce7805))

# [1.28.0](https://github.com/reparteix/reparteix/compare/v1.27.0...v1.28.0) (2026-04-10)


### Features

* Liquidació 1-click per període ([#102](https://github.com/reparteix/reparteix/issues/102)) ([5588a0d](https://github.com/reparteix/reparteix/commit/5588a0da85f5438ffd98c434ab9cc94452fd0dd3))

# [1.27.0](https://github.com/reparteix/reparteix/compare/v1.26.0...v1.27.0) (2026-04-10)


### Features

* add guided onboarding wizard ([#98](https://github.com/reparteix/reparteix/issues/98)) ([928fb35](https://github.com/reparteix/reparteix/commit/928fb3568a779e571c07fbb3c9cd3152338090cd))

# [1.26.0](https://github.com/reparteix/reparteix/compare/v1.25.0...v1.26.0) (2026-04-09)


### Features

* allow editing expenses and payments ([#96](https://github.com/reparteix/reparteix/issues/96)) ([2a64392](https://github.com/reparteix/reparteix/commit/2a64392f8f379e743ae86dc120691f8eec81d3de))

# [1.25.0](https://github.com/reparteix/reparteix/compare/v1.24.0...v1.25.0) (2026-04-09)


### Features

* arxivar despeses saldades massivament quan tots els balanços són 0 ([#95](https://github.com/reparteix/reparteix/issues/95)) ([8941cea](https://github.com/reparteix/reparteix/commit/8941ceab01bef3e3281e0e427dd33867b9a01133))

# [1.24.0](https://github.com/reparteix/reparteix/compare/v1.23.0...v1.24.0) (2026-04-08)


### Bug Fixes

* badge consistency, add SDK archive tests, update SKILL.md and README" ([ed1ba4e](https://github.com/reparteix/reparteix/commit/ed1ba4e1a64964007a3ade24e6b7d0c3de456b28))


### Features

* arxivar grups ([00a0074](https://github.com/reparteix/reparteix/commit/00a0074272a2337c8a2bc2332fc2d15c26893271))

# [1.23.0](https://github.com/reparteix/reparteix/compare/v1.22.0...v1.23.0) (2026-04-08)


### Features

* repartiment flexible de despeses — imports fixos i UX proporcional millorada ([#91](https://github.com/reparteix/reparteix/issues/91)) ([9549610](https://github.com/reparteix/reparteix/commit/9549610386b1d83d895c01a72b3429b63ec9eda2))

# [1.22.0](https://github.com/reparteix/reparteix/compare/v1.21.0...v1.22.0) (2026-04-08)


### Features

* handle member colors beyond first 10 users using golden-angle HSL generation ([5c4abfb](https://github.com/reparteix/reparteix/commit/5c4abfbdf38371bc24364faa1245265ae7896d57))

# [1.21.0](https://github.com/reparteix/reparteix/compare/v1.20.0...v1.21.0) (2026-04-08)


### Bug Fixes

* remove verbose optimization metric from balance UI per review feedback ([33dc723](https://github.com/reparteix/reparteix/commit/33dc7233e82d04c3f090b349744678ad6510af35))
* use integer-cent matrix with two-pass allocation for exact naive settlement conservation ([8cd9d93](https://github.com/reparteix/reparteix/commit/8cd9d93431a984cdf273caded6a3d075d7e921a3))


### Features

* add debt netting module with naive vs minimized transfer comparison ([b859327](https://github.com/reparteix/reparteix/commit/b859327e6540af07a609922a76d31a8d12944019))

# [1.20.0](https://github.com/reparteix/reparteix/compare/v1.19.0...v1.20.0) (2026-04-07)


### Bug Fixes

* regenerate member IDs in copy import; guard CompressionStream compatibility ([faf34be](https://github.com/reparteix/reparteix/commit/faf34be74124b9a18f0c00f44fd1e25ac60a7ae2))


### Features

* share group via URL with compressed base64url payload ([50cd1d0](https://github.com/reparteix/reparteix/commit/50cd1d008cd95c13c25a8ad06217689b0868558d))

# [1.19.0](https://github.com/reparteix/reparteix/compare/v1.18.0...v1.19.0) (2026-04-07)


### Features

* fer sticky la data de la despesa a la llista mentre fas scroll ([289b0af](https://github.com/reparteix/reparteix/commit/289b0afcf380b0f52643d0dbba8bb6dd769b30ef))

# [1.18.0](https://github.com/reparteix/reparteix/compare/v1.17.0...v1.18.0) (2026-04-06)


### Bug Fixes

* guard against missing STAGING_TOKEN in pr-preview workflow ([4530a76](https://github.com/reparteix/reparteix/commit/4530a76f0c572ae7c26b4d7328575b9282248749))


### Features

* add GitHub deployment status to PR preview workflow ([5718b8b](https://github.com/reparteix/reparteix/commit/5718b8b7d7e8ee930290efc4b04b855ee340ce45))
* add PR preview deployments with configurable base path ([77860ea](https://github.com/reparteix/reparteix/commit/77860ea71bbc2788300ac795e20e21d4ba8ddaae))

# [1.17.0](https://github.com/reparteix/reparteix/compare/v1.16.0...v1.17.0) (2026-04-05)


### Features

* de-emphasize add-member action to reduce accidental triggers ([d052315](https://github.com/reparteix/reparteix/commit/d0523154696a063cf719d2c052ed84ae8b0b7316))

# [1.16.0](https://github.com/reparteix/reparteix/compare/v1.15.0...v1.16.0) (2026-03-31)


### Features

* fixed full-screen layout in GroupDetail — only tab content scrolls ([1037ae4](https://github.com/reparteix/reparteix/commit/1037ae41d61141f6445a592c67b3380684152d7a))
* sticky group title header in GroupDetail view ([39eace6](https://github.com/reparteix/reparteix/commit/39eace6f5e1b507cdf65cd6d5622b45936b150d6))

# [1.15.0](https://github.com/reparteix/reparteix/compare/v1.14.0...v1.15.0) (2026-03-31)


### Features

* afegir total per dia a la capçalera del grup ([cb649b8](https://github.com/reparteix/reparteix/commit/cb649b8beb8284a12ced65b2b14493b54e9705f9))
* ordenar i agrupar despeses per dia ([10eca2a](https://github.com/reparteix/reparteix/commit/10eca2a4a757ac30ca6b6e70ba40a9322533dc9d))

# [1.14.0](https://github.com/reparteix/reparteix/compare/v1.13.0...v1.14.0) (2026-03-31)


### Features

* add dark mode support with theme toggle ([212f333](https://github.com/reparteix/reparteix/commit/212f3333af471405261678df301609c69300106b))

# [1.13.0](https://github.com/reparteix/reparteix/compare/v1.12.3...v1.13.0) (2026-03-31)


### Bug Fixes

* use vitest/config defineConfig and add PR CI workflow ([36e20b2](https://github.com/reparteix/reparteix/commit/36e20b2469e334602e766a622706fe0253f17eb4))


### Features

* add store tests, coverage config, and CI coverage reporting ([cd84f46](https://github.com/reparteix/reparteix/commit/cd84f4664bb8ddeb04489ade7a94f8f4b5095402))

## [1.12.3](https://github.com/reparteix/reparteix/compare/v1.12.2...v1.12.3) (2026-03-31)


### Bug Fixes

* corregir color text botons eliminar (destructive-foreground) ([a9fd543](https://github.com/reparteix/reparteix/commit/a9fd5430fc1be3e91ad2c7c95d3221da09228f94))

## [1.12.2](https://github.com/reparteix/reparteix/compare/v1.12.1...v1.12.2) (2026-03-31)


### Bug Fixes

* corregir importació de fitxers - el redirect ara funciona correctament ([f9b714b](https://github.com/reparteix/reparteix/commit/f9b714b078f6b619f262f6ef1f8366240210f1ad))

## [1.12.1](https://github.com/reparteix/reparteix/compare/v1.12.0...v1.12.1) (2026-03-30)


### Bug Fixes

* **ci:** restore push trigger for GitHub Pages deploy workflow ([80351c3](https://github.com/reparteix/reparteix/commit/80351c32ab5f902cab8e4905a643342ec76e56c6))

# [1.12.0](https://github.com/reparteix/reparteix/compare/v1.11.0...v1.12.0) (2026-03-30)


### Features

* millora disseny home – gradient header, empty state, progressive form ([17f8208](https://github.com/reparteix/reparteix/commit/17f82081730369fb88598b4b8de546c06d325ee2))
* redesign GroupList home page for better UX ([99c25be](https://github.com/reparteix/reparteix/commit/99c25bea53f73c1cf014ef6cebd517e8300a37fb))

# [1.11.0](https://github.com/reparteix/reparteix/compare/v1.10.0...v1.11.0) (2026-03-30)


### Features

* add PWA install prompt and fix version in deploys ([542c2a2](https://github.com/reparteix/reparteix/commit/542c2a2d2060b4b6d3e59f7026f3d0a3ccc276e1))

# [1.10.0](https://github.com/reparteix/reparteix/compare/v1.9.1...v1.10.0) (2026-03-30)


### Bug Fixes

* address review comments — typo, filename, and jsdoc ([242157b](https://github.com/reparteix/reparteix/commit/242157b48cd552009b1ac3592494c08a4315eadb))


### Features

* **pwa:** add ReparteixExportV1 envelope, file handling, and legacy import support ([cd68952](https://github.com/reparteix/reparteix/commit/cd68952f7e2c44f20f2d3cfed3444f361012ccd0))

## [1.9.1](https://github.com/reparteix/reparteix/compare/v1.9.0...v1.9.1) (2026-03-30)


### Bug Fixes

* **pages:** use root base path for custom domain app.reparteix.cat ([84334ca](https://github.com/reparteix/reparteix/commit/84334ca109c51a1b85300cdd9907f8ee6d8e8912))

# [1.9.0](https://github.com/pilipilisbot/reparteix/compare/v1.8.0...v1.9.0) (2026-03-30)


### Features

* **sync:** processar JSON per actualitzar un grup (base de sincronització) ([a55aa9b](https://github.com/pilipilisbot/reparteix/commit/a55aa9b88dfe5e59412c28058a115cd646e65938))

# [1.8.0](https://github.com/pilipilisbot/reparteix/compare/v1.7.0...v1.8.0) (2026-03-30)


### Features

* Import/Export JSON local per backup i migració ([7559da4](https://github.com/pilipilisbot/reparteix/commit/7559da413ffdf26f4c48a8b7cecdfc8915f1ee7a))

# [1.7.0](https://github.com/pilipilisbot/reparteix/compare/v1.6.0...v1.7.0) (2026-03-29)


### Features

* add confirmation dialog before deleting items ([b65b56f](https://github.com/pilipilisbot/reparteix/commit/b65b56f21a217c735d8d25159d324cf8c270f189))

# [1.6.0](https://github.com/pilipilisbot/reparteix/compare/v1.5.0...v1.6.0) (2026-03-29)


### Features

* millora disseny - total grup, color pagador, fix posició foto tiquet ([6aae86f](https://github.com/pilipilisbot/reparteix/commit/6aae86f69a04e45393e98e00669378dcc0cf6d8d))

# [1.5.0](https://github.com/pilipilisbot/reparteix/compare/v1.4.0...v1.5.0) (2026-03-29)


### Features

* add direct camera capture option for expense receipts ([9117b25](https://github.com/pilipilisbot/reparteix/commit/9117b25ead20d0bca1a081fead1489f8814937b6))

# [1.4.0](https://github.com/pilipilisbot/reparteix/compare/v1.3.0...v1.4.0) (2026-03-29)


### Features

* add proportional expense splitting ([eb5a179](https://github.com/pilipilisbot/reparteix/commit/eb5a17948442226f25f77da099f0e8e23a150f19))

# [1.3.0](https://github.com/pilipilisbot/reparteix/compare/v1.2.0...v1.3.0) (2026-03-29)


### Bug Fixes

* address code review issues in receipt photo feature ([bdb964c](https://github.com/pilipilisbot/reparteix/commit/bdb964c9319225e3efaee2242d3881c4b71afba7))
* address receipt photo code review issues ([ac0a188](https://github.com/pilipilisbot/reparteix/commit/ac0a1886c40672696f8c273ce2a4e6ba4dae9301))
* address receipt photo code review issues (capture, reset timing, type safety) ([834edd4](https://github.com/pilipilisbot/reparteix/commit/834edd47b9f26e3d294f6e42a9003dc0f4c1a0a0))
* improve receipt modal accessibility (aria-modal, keyboard handling, focus management) ([eaec6c2](https://github.com/pilipilisbot/reparteix/commit/eaec6c2c906ea4837dafa3f07f43888adc7ca82f))


### Features

* add receipt photo to expenses ([f93601e](https://github.com/pilipilisbot/reparteix/commit/f93601e0c996c78462b4c5fc3b2b5e81a79aff08))
* add receipt photo to expenses ([8be1b92](https://github.com/pilipilisbot/reparteix/commit/8be1b92bacbc37fe5aeb1093383df924267b411e))

# [1.2.0](https://github.com/pilipilisbot/reparteix/compare/v1.1.0...v1.2.0) (2026-03-29)


### Features

* simplify group creation and add group settings page ([db163fc](https://github.com/pilipilisbot/reparteix/commit/db163fccbe08b87c3a74435e5ac6740052dc2252))

# [1.1.0](https://github.com/pilipilisbot/reparteix/compare/v1.0.0...v1.1.0) (2026-03-29)


### Features

* prevent deleting members with movements and allow renaming ([a92c769](https://github.com/pilipilisbot/reparteix/commit/a92c7693ca5ace41e1ec9b62d2aa20cff3c2c63d))

# 1.0.0 (2026-03-29)


### Bug Fixes

* add .npmrc with legacy-peer-deps to resolve vite-plugin-pwa peer dep conflict with vite 8 ([8db124d](https://github.com/pilipilisbot/reparteix/commit/8db124da6a7bdea98ff7badc10942b521c0d04a3))
* add input validation and payment recording feedback ([1191dd5](https://github.com/pilipilisbot/reparteix/commit/1191dd586601630f43b6926abfaa4699cc8078fc))
* add missing runtime and test dependencies for CI build ([b31cd42](https://github.com/pilipilisbot/reparteix/commit/b31cd42d7454dd885bc5ce464d67030996ab6083))
* address code review feedback - title attr, remove invalid required on Radix Select ([20c44ac](https://github.com/pilipilisbot/reparteix/commit/20c44ac7ad085c574f41b4c1b98bdd0bc527eea7))
* clean up setInterval on component unmount in PWAUpdatePrompt ([58282ea](https://github.com/pilipilisbot/reparteix/commit/58282ea99be327b76794a2febe1b4aa46f7464ed))
* **release:** add missing semantic-release plugins ([4ae00f5](https://github.com/pilipilisbot/reparteix/commit/4ae00f5f18dff4b3bc115b4841baa05a7f2076c3))
* remove unsupported required attr from Radix Select ([6af69f3](https://github.com/pilipilisbot/reparteix/commit/6af69f30c20733b3262046a4ed69126f582a9abf))
* use generic error message in SDK addMember ([3175ba8](https://github.com/pilipilisbot/reparteix/commit/3175ba83b6c63678d301a6e594e74a0337362192))


### Features

* add footer with version and made with love with AI text ([41d7d5b](https://github.com/pilipilisbot/reparteix/commit/41d7d5b340558c79640cf63364891717a7e21afb))
* add release workflow and CHANGELOG.md ([8312e17](https://github.com/pilipilisbot/reparteix/commit/8312e1788fcb40f4de755d53b5de6050980ef2b3))
* add SKILL.md for OpenClaw agent compatibility ([7507ee3](https://github.com/pilipilisbot/reparteix/commit/7507ee38fb27ff178e5176220ae2580b57d36d14))
* convert app to installable PWA with service worker and offline support ([efc9935](https://github.com/pilipilisbot/reparteix/commit/efc9935c8c49c73eac41bee91f883184c65ee3e6))
* extract headless SDK and domain barrel exports ([a16c4e8](https://github.com/pilipilisbot/reparteix/commit/a16c4e86f59c78e5f0f7bedc268f3aeae4bcc970))
* fully automatic releases via semantic-release on merge to main ([744eba9](https://github.com/pilipilisbot/reparteix/commit/744eba98c362b13771d60729a96a6bd0ef859570))
* implement Phase 0 + Phase 1 MVP - project setup and core local functionality ([b6160ba](https://github.com/pilipilisbot/reparteix/commit/b6160ba587bcababa81af343826614bdf5aebb00))
* install TailwindCSS v4, Zod, add settlements/payments UI ([5bb93c1](https://github.com/pilipilisbot/reparteix/commit/5bb93c1acf23125fb67a88b15e52ee2e7fe1435b))
* integrate shadcn/ui components across all features ([99d7af5](https://github.com/pilipilisbot/reparteix/commit/99d7af5d562aa9905c1195992436cb0e1add6e71))
* scaffold Reparteix app and enable GitHub Pages deployment ([461c057](https://github.com/pilipilisbot/reparteix/commit/461c057af5e80f51b43f56ddd18b67af711b7f56))

# Changelog

All notable changes to this project will be documented in this file.
This file is auto-generated by [semantic-release](https://semantic-release.gitbook.io/semantic-release/) on every merge to `main`.

## [v1.0.0] - 2026-03-29

### Added
- Footer with running version and "Fet amb ❤️ i molta IA" attribution
- PWA support with offline-first architecture and update prompt
- GitHub Actions workflow for automated releases with changelog
- Expense splitting across multiple groups with balance calculation
- Settlement tracking for paid debts
- Local-first data storage via IndexedDB (Dexie)
- Sync via encrypted GitHub Gist snapshot

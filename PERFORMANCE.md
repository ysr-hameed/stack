# SDK and live API measurements

Measured 9 December 2026 from one developer workstation against the deployed
Auth and Billing Workers, using the current workspace SDK. These are observations,
not regional latency guarantees or a load test.

| Operation | SDK median | Direct fetch median | Samples per path | Requests per operation |
| --- | ---: | ---: | ---: | ---: |
| Read current session | 249.5 ms | 260.1 ms | 8 | 1 |
| List current user's invoices | 794.4 ms | 785.7 ms | 8 | 1 |

The reported median is the upper middle sample of eight sorted observations.
P95 (the maximum in this small sample) was 274.6/295.3 ms for SDK/direct session
reads, and 846.8/841.9 ms for SDK/direct invoices. Alternating SDK/direct order
and warming both paths reduced connection-order bias. Differences of a few
milliseconds are network noise here; these results do not establish that one
transport is faster. Billing includes cross-account Auth validation, so its
baseline is materially slower than the Auth session endpoint.

Two SDK sign-ins each made one request, with an upper sample of 426.7 ms. The
two direct sign-ins included initial connection setup (upper sample 1116.9 ms),
so those values are **not a fair comparative sign-in benchmark**. A larger,
warmed, geographically distributed sample is needed for a sign-in claim.

Five simultaneous identical SDK session reads shared one HTTP request; five
simultaneous invoice reads also shared one. Deduplication is per client/session
and only while a request is pending. Successful responses are not retained as
an authorization cache. No automatic retries are made for billing mutations.

The test used a dedicated, temporary verified identity, a random password and
real live sign-in/session/invoice calls. No payment was initiated. The identity
and cascading sessions were deleted afterwards. Tokens/passwords and production
user data are absent from this report.

## Request budgets in the web application

Project overview requests project metadata/counts, billing aggregates and audit
activity. User pages, keys, domains, plans, coupons/refunds and per-user billing
load when their section is opened. Operator screens no longer fetch the
operator's own consumer subscription/invoices as if they were project records.
Aggregate billing queries return grouped counts/sums instead of materializing
all subscriptions and invoices in a Worker. Catalog MRR is explicitly an
estimate; invoices are the source of recorded payment revenue.

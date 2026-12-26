# Security Specification — Dar Atheer Perfume Store

## 1. Data Invariants
1. Only verified administrators (`yaser1000as@gmail.com` with `email_verified == true` or UIDs listed in `/admins/{uid}` with `email_verified == true`) can create, update, or delete `/categories`, `/products`, `/settings/store`, and `/admins`.
2. Hidden categories (`isActive == false`) and hidden products (`isActive == false`) are unreadable by non-admin visitors on both `get` and `list`.
3. A product cannot reference a non-existent `categoryId`.
4. Customer orders (`/orders/{orderId}`) contain PII and are strictly unreadable (`get`/`list`), uneditable, and undeletable by anyone except verified admins.
5. Public checkout creation on `/orders/{orderId}` forces `status == 'new'`, `adminNote == ''`, `total == subtotal + shippingFee`, and server timestamps (`createdAt == request.time`, `updatedAt == request.time`).
6. Order line items (`/orders/{orderId}/items/{itemId}`) must be written in the same atomic batch (`getAfter(order).createdAt == request.time`), must reference an existing active product, and must match the server's authoritative unit price (`salePrice != null ? salePrice : price`).
7. Terminal order states (`completed`, `cancelled`) cannot be mutated except by an admin override, and `createdAt`/`orderNumber`/`subtotal`/`shippingFee`/`total`/`itemCount` remain immutable.
8. Every document ID matches `^[a-zA-Z0-9_\-]+$` and `<= 128` characters. All strings and arrays have strict `.size()` caps.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated Product Creation**: `POST /products/p1` with valid schema -> `PERMISSION_DENIED`.
2. **Non-Admin Product Price Tampering**: Signed-in normal customer `PATCH /products/p1 { price: 1 }` -> `PERMISSION_DENIED`.
3. **Email Spoofing Attack**: Auth token `{ email: "yaser1000as@gmail.com", email_verified: false }` `LIST /orders` -> `PERMISSION_DENIED`.
4. **Privilege Escalation Self-Admin**: Non-admin user `PUT /admins/{theirUid}` -> `PERMISSION_DENIED`.
5. **Hidden Product Scraping**: Visitor `GET /products/hidden1` (`isActive: false`) -> `PERMISSION_DENIED`.
6. **Blanket Order List Scraping (PII Leak)**: Visitor or non-admin signed-in user `LIST /orders` -> `PERMISSION_DENIED`.
7. **Order Status Shortcutting**: Visitor `POST /orders/o1` with `status: "completed"` -> `PERMISSION_DENIED`.
8. **Order Shadow Field Injection**: Visitor `POST /orders/o1` adding extra field `isPaid: true` -> `PERMISSION_DENIED`.
9. **Order Total Math Tampering**: Visitor `POST /orders/o1` with `subtotal: 500, shippingFee: 30, total: 1` -> `PERMISSION_DENIED`.
10. **Order Item Price Tampering**: Visitor writes `/orders/o1/items/i1` with `unitPrice: 1` when product price is `450` -> `PERMISSION_DENIED`.
11. **Orphan Order Item Injection**: Visitor writes `/orders/oldOrder/items/i99` to an existing older order -> `PERMISSION_DENIED`.
12. **Resource Poisoning / Oversized String**: Admin writes product with 5000-character `name` or 12-element `images` array -> `PERMISSION_DENIED`.

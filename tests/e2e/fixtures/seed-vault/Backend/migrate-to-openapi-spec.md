---
status: done
version: 5
repo: acme/api
branch: feat/openapi
---

# Migrate to OpenAPI spec-first development

Move from hand-rolled Express routes to a spec-first workflow: write
`openapi.yaml`, generate types and validation, generate client SDKs.

- [x] Write `openapi.yaml` covering all existing endpoints
- [x] Integrate `express-openapi-validator` for request validation
- [x] Generate TypeScript types via `openapi-typescript`
- [x] Generate browser SDK via `openapi-fetch`
- [x] Remove hand-written Zod schemas that duplicate the spec

:::matrix{q="SDK generation options"}
| tool | bundle size | TypeScript | streaming support |
| openapi-fetch | small | excellent | no |
| axios-generated | medium | good | no |
| hey-api | small | excellent | partial |
:::

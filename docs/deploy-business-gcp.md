# Deploy Business Panel lên Google Cloud Run (dev)

Runbook triển khai và cập nhật **Business Panel độc lập** (`ENABLE_WEBSITE_ADDON=false`, không Redis sidecar, không Website Add-on) theo [ADR-0177](decisions/2027-01-01-business-panel-cloud-run-and-web-sign-in.md) và [ADR-0173](decisions/2027-01-01-independent-business-panel-foundation.md).

Chạy từng khối trong **cùng một phiên Bash mới** từ thư mục gốc repo. Dừng ngay khi có lỗi. Không cần Docker local hay CI/CD. Không dùng quy trình này cho production.

## Cấu hình Dev đã xác minh (02/01/2027)

| Thành phần | Trạng thái / Giá trị hiện tại | Rollback baseline |
|---|---|---|
| GCP Project / Region | `project-0054b952-b787-4bd8-bf5` · `australia-southeast1` (Sydney) | — |
| Business Panel Cloud Run | `tm-business-temp`, revision `tm-business-temp-00013-tov` (100% traffic, ADR-0188 collapsible icon-rail sidebar + ADR-0182/0183 + ADR-0173/0175/0176), 0–1 instance, `1 vCPU / 1 GiB`, không Redis | `tm-business-temp-00010-qim` |
| Panel Cloud Run Origin | `https://tm-business-temp-i6xrytjl7q-ts.a.run.app` (chặn truy cập trực tiếp bằng `403 FORBIDDEN_ORIGIN`) | — |
| Panel Secret Manager | `tm-business-temp-env` version `1`, mount `/secrets/business/env.json` | Version `1` |
| Cloudflare Worker | `tradiekite-dev-sites` (version `53c340fb-dbde-4f41-b23d-7eee9acf1c91`), Custom Domain `https://dev-sites.tradiekite.com.au`, `workers_dev: false`, `preview_urls: false` | Rollback bằng `wrangler rollback` |
| Business Dev DB (Neon) | `ep-plain-dawn-bkr83fbh-pooler.c-2.ap-southeast-2.aws.neon.tech/tradiekite-business` (migration `0000`–`0004`), runtime role `tradiemate_business_api` (`tm_business_runtime`) | — |
| Core API Dev Cloud Run | `tm-core-temp`, revision [`tm-core-temp-00053-bup`](qa/2027-01-02-web-sign-in-cookie/index.html) (`tm-core-temp-env` version `8`: `BUSINESS_PANEL_URL=https://dev-sites.tradiekite.com.au`, `AUTH_COOKIE_DOMAIN=tradiekite.com.au`, [39/39 migration](qa/2027-01-02-core-dev-0038-a1-a4/index.html)) | `tm-core-temp-00050-des` (secret v8) |
| Web Dev Cloud Run | `tm-web-temp`, revision `tm-web-temp-00014-sab` (`https://dev.tradiekite.com.au`, metadata & redirect guard đã đồng bộ) | `tm-web-temp-00009-mej` |

[Báo cáo TRAD-242](qa/2027-01-01-dev-release-phase-3b3c/index.html) ghi nhận bản Panel và Web từ `176e0ae`, Core từ `5449001` và 36 migration Core đã đối chiếu. Chưa bật tự động gửi SMS.

> **Lưu ý bảo mật:**
> - Không mở trực tiếp `*.run.app` cho trình duyệt; mọi request tới `tm-business-temp` phải có header `x-panel-origin-secret` khớp hằng thời gian từ Cloudflare Worker `tradiekite-dev-sites`.
> - Không đặt `PANEL_INTAKE_RATE_SECRET` trên dev nếu chưa bật intake form công khai; khi thiếu secret này, `POST /public/panel/enquiries/:key` trả `503` an toàn thay vì fallback sang `INTERNAL_SERVICE_TOKEN`.
> - Website Add-on vẫn tắt hoàn toàn (`ENABLE_WEBSITE_ADDON=false`). Không bật lại cho tới khi Business Panel và mobile app hoàn tất theo `AGENTS.md`.

---

## 1. Kiểm tra trước khi deploy

Cần Node 24, npm, Git, Python 3, curl, `gcloud` đã đăng nhập và `wrangler` (nếu cập nhật Worker). Không cấp thêm quyền cho service account mặc định của project.

```bash
set -euo pipefail
export CLOUDSDK_CORE_PROJECT=project-0054b952-b787-4bd8-bf5
export CLOUDSDK_RUN_REGION=australia-southeast1
P=$CLOUDSDK_CORE_PROJECT
R=$CLOUDSDK_RUN_REGION
S=tm-business-temp
D=$(mktemp -d)
TAG=$(git rev-parse --short HEAD)-$(date -u +%Y%m%d%H%M%S)
IMAGE="$R-docker.pkg.dev/$P/$S/$S:$TAG"

gcloud auth list --filter=status:ACTIVE
gcloud run services describe "$S" --format='yaml(status.url,status.traffic,spec.template.spec.serviceAccountName,spec.template.spec.volumes)'
OLD=$(gcloud run services describe "$S" --format=json | python3 -c '
import sys, json
s = json.load(sys.stdin)
active = [t for t in s["status"]["traffic"] if t.get("percent") == 100]
assert len(active) == 1, "Check traffic split manually"
print(active[0]["revisionName"])')
echo "Rollback revision: $OLD"
git log -1 --oneline
git status --short
```

### Kiểm tra migration Business DB trước khi đổi code có thay đổi schema

Runtime của Panel dùng role hạn chế `tradiemate_business_api` (thuộc `tm_business_runtime`, `NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS`) và kiểm tra bằng `assertBusinessRole(db, 'tm_business_runtime')` khi khởi động. Không dùng role owner trong runtime secret.

Nếu có migration mới trong `tradie-kite-business/db/drizzle/`:
1. Chạy migration riêng bằng owner connection string từ 1Password (không lưu ra đĩa, không commit).
2. Cấp quyền `SELECT, INSERT, UPDATE, DELETE` trên bảng mới (và `USAGE, SELECT` trên sequence nếu có) cho `tm_business_runtime`.
3. Xác nhận danh sách bảng trong `drizzle.__drizzle_migrations` khớp thư mục `tradie-kite-business/db/drizzle/`.

---

## 2. Build và kiểm thử trong thư mục tạm

Chỉ đóng gói commit `HEAD` đã commit cùng artifact đã biên dịch. Không đưa `.env`, key hoặc mã nguồn mobile/web vào context build.

```bash
mkdir -p "$D/src" "$D/image"
git archive HEAD | tar -x -C "$D/src"

(
  cd "$D/src"
  npm ci --no-audit --no-fund \
    -w packages/domain \
    -w packages/contracts \
    -w packages/auth \
    -w packages/chronokit \
    -w packages/site-schema \
    -w packages/site-sections \
    -w packages/ui \
    -w tradie-kite-business/db \
    -w tradie-kite-business/panel
  npm run build -w packages/domain
  npm run build -w packages/contracts
  npm run build -w packages/auth
  npm run build -w packages/chronokit
  npm run build -w packages/site-schema
  npm run build -w packages/site-sections
  npm run build -w packages/ui
  npm run build -w tradie-kite-business/db
  npm test -w packages/chronokit
  npm run type-check -w tradie-kite-business/panel
  npm test -w tradie-kite-business/panel
  npm run test:server -w tradie-kite-business/panel

  (
    cd tradie-kite-business/panel
    NEXT_PUBLIC_PANEL_URL=https://dev-sites.tradiekite.com.au \
    NEXT_PUBLIC_WEB_URL=https://dev.tradiekite.com.au \
    NEXT_PUBLIC_CORE_API_URL=https://dev-api.tradiekite.com.au \
    NEXT_PUBLIC_ENABLE_WEBSITE_ADDON=false \
    PANEL_URL=https://dev-sites.tradiekite.com.au \
    CORE_AUTH_URL=https://dev-api.tradiekite.com.au/api/auth \
    npx next build
  )

  cp package.json package-lock.json "$D/image/"
  for w in packages/domain packages/contracts packages/auth packages/chronokit packages/site-schema packages/site-sections packages/ui tradie-kite-business/db; do
    mkdir -p "$D/image/$w"
    cp -R "$w/dist" "$w/package.json" "$D/image/$w/"
  done
  cp packages/domain/trade-specialties.json "$D/image/packages/domain/"
  mkdir -p "$D/image/packages/chronokit/src"
  cp -R packages/chronokit/src/styles "$D/image/packages/chronokit/src/"
  mkdir -p "$D/image/packages/ui/src"
  cp -R packages/ui/src/styles "$D/image/packages/ui/src/"

  mkdir -p "$D/image/tradie-kite-business/panel"
  cp tradie-kite-business/tsconfig.base.json "$D/image/tradie-kite-business/"
  cp -R \
    tradie-kite-business/panel/.next \
    tradie-kite-business/panel/public \
    tradie-kite-business/panel/server \
    tradie-kite-business/panel/config \
    tradie-kite-business/panel/server.ts \
    tradie-kite-business/panel/next.config.ts \
    tradie-kite-business/panel/tsconfig.json \
    tradie-kite-business/panel/package.json \
    "$D/image/tradie-kite-business/panel/"
  rm -rf "$D/image/tradie-kite-business/panel/server/test"
)

cat > "$D/image/bootstrap.cjs" <<'JS'
const fs = require('node:fs');
const path = '/secrets/business/env.json';
if (fs.existsSync(path)) {
  const parsed = JSON.parse(fs.readFileSync(path, 'utf8'));
  for (const [k, v] of Object.entries(parsed)) {
    if (typeof v === 'string' && v.length > 0 && !process.env[k]) {
      process.env[k] = v;
    }
  }
}
process.env.NODE_ENV = 'production';
process.env.ENABLE_WEBSITE_ADDON = 'false';
JS

cat > "$D/image/Dockerfile" <<'DOCKER'
FROM node:24-bookworm-slim
WORKDIR /app
COPY --chown=node:node . .
RUN npm ci --omit=dev --no-audit --no-fund \
    -w packages/domain \
    -w packages/contracts \
    -w packages/auth \
    -w packages/chronokit \
    -w packages/site-schema \
    -w packages/site-sections \
    -w packages/ui \
    -w tradie-kite-business/db \
    -w tradie-kite-business/panel
USER node
WORKDIR /app/tradie-kite-business/panel
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
RUN test -r .next/BUILD_ID && test -r server.ts && test -x /app/node_modules/.bin/tsx && node -e "require.resolve('next')"
CMD ["node", "--require", "/app/bootstrap.cjs", "/app/node_modules/.bin/tsx", "server.ts"]
DOCKER

(cd "$D/image" && gcloud meta list-files-for-upload | head -n 40)
```

---

## 3. Build image bằng Cloud Build (service account tạm)

```bash
BUCKET="${P}_${R}_cloudbuild"
NAME=tm-biz-build-$(date +%s)
B="$NAME@$P.iam.gserviceaccount.com"
COND="expression=resource.name.startsWith('projects/_/buckets/$BUCKET/objects/$NAME/'),title=$NAME"

gcloud iam service-accounts create "$NAME" --display-name="Temporary build SA for tm-business-temp"
gcloud artifacts repositories add-iam-policy-binding "$S" --location="$R" \
  --member="serviceAccount:$B" --role=roles/artifactregistry.writer >/dev/null
gcloud storage buckets add-iam-policy-binding "gs://$BUCKET" \
  --member="serviceAccount:$B" --role=roles/storage.objectViewer --condition="$COND" >/dev/null

cat > "$D/build.json" <<JSON
{"steps":[{"name":"gcr.io/cloud-builders/docker","args":["build","-t","$IMAGE","."]}],"images":["$IMAGE"],"options":{"logging":"NONE"}}
JSON

gcloud builds submit "$D/image" --region="$R" --config="$D/build.json" \
  --service-account="projects/$P/serviceAccounts/$B" \
  --gcs-source-staging-dir="gs://$BUCKET/$NAME" --suppress-logs
gcloud artifacts docker images describe "$IMAGE" --format='value(image_summary.digest)'
```

---

## 4. Cập nhật Secret (tùy chọn) và triển khai revision thử

Mặc định giữ nguyên version secret `tm-business-temp-env` đang mount.

Các khóa trong JSON secret `/secrets/business/env.json`:
- `BUSINESS_DATABASE_URL`: Neon pooled connection string của role hạn chế `tradiemate_business_api`.
- `INTERNAL_SERVICE_TOKEN`: khớp với Core API `tm-core-temp-env`.
- `PANEL_ORIGIN_SECRET`: chuỗi ngẫu nhiên 32+ byte dùng chung với Cloudflare Worker `tradiekite-dev-sites`.

> Khi cần xoay `PANEL_ORIGIN_SECRET`, thêm version secret mới cho `tm-business-temp-env`, cập nhật Worker secret (`npx wrangler secret put PANEL_ORIGIN_SECRET --name tradiekite-dev-sites`) và verify ngay. Không ghi secret ra file commit hay lịch sử shell.

Triển khai revision thử (`--no-traffic`):

```bash
CANDIDATE=check-$(date +%s)
gcloud run services update "$S" --no-traffic --tag="$CANDIDATE" \
  --image="$IMAGE"

gcloud run services describe "$S" --format=json > "$D/service.json"
read -r NEW URL < <(python3 - "$D/service.json" "$CANDIDATE" <<'PY'
import json, sys
t = next(t for t in json.load(open(sys.argv[1]))["status"]["traffic"] if t.get("tag") == sys.argv[2])
print(t["revisionName"], t["url"])
PY
)
echo "Candidate: $NEW $URL"
```

### Smoke test revision thử trước khi chuyển traffic

Đọc `PANEL_ORIGIN_SECRET` tạm từ Secret Manager vào bộ nhớ shell (không in ra terminal) để kiểm tra cả trường hợp chặn trực tiếp lẫn trường hợp đi qua origin secret hợp lệ:

```bash
ORIGIN_SECRET=$(gcloud secrets versions access latest --secret=tm-business-temp-env | python3 -c 'import json,sys; print(json.load(sys.stdin)["PANEL_ORIGIN_SECRET"])')

# 1. Không có secret -> 403
test "$(curl -sS -o /dev/null -w '%{http_code}' "$URL/health")" = 403
# 2. Sai secret -> 403
test "$(curl -sS -o /dev/null -w '%{http_code}' -H 'x-panel-origin-secret: wrong' "$URL/health")" = 403
# 3. Đúng secret nhưng sai Host -> 403
test "$(curl -sS -o /dev/null -w '%{http_code}' -H "x-panel-origin-secret: $ORIGIN_SECRET" -H 'x-forwarded-host: evil.example' "$URL/health")" = 403
# 4. Đúng secret + đúng forwarded host -> /health 200 postgres=ok
curl -fsS -H "x-panel-origin-secret: $ORIGIN_SECRET" -H 'x-forwarded-host: dev-sites.tradiekite.com.au' -H 'x-forwarded-proto: https' "$URL/health" \
  | python3 -c 'import json,sys; d=json.load(sys.stdin); assert d["status"]=="ok" and d["checks"]["postgres"]=="ok"'
# 5. /v1/me 401 & /v1/sites 404 (Website Add-on off)
test "$(curl -sS -o /dev/null -w '%{http_code}' -H "x-panel-origin-secret: $ORIGIN_SECRET" -H 'x-forwarded-host: dev-sites.tradiekite.com.au' -H 'x-forwarded-proto: https' "$URL/v1/me")" = 401
test "$(curl -sS -o /dev/null -w '%{http_code}' -H "x-panel-origin-secret: $ORIGIN_SECRET" -H 'x-forwarded-host: dev-sites.tradiekite.com.au' -H 'x-forwarded-proto: https' "$URL/v1/sites")" = 404
# 6. /sign-in redirect về Web Dev
curl -sSI -H "x-panel-origin-secret: $ORIGIN_SECRET" -H 'x-forwarded-host: dev-sites.tradiekite.com.au' -H 'x-forwarded-proto: https' "$URL/sign-in" \
  | grep -qi '^location: https://dev\.tradiekite\.com\.au/sign-in'

unset ORIGIN_SECRET
```

---

## 5. Chuyển traffic Cloud Run & kiểm tra qua `dev-sites.tradiekite.com.au`

Chỉ chuyển traffic khi toàn bộ smoke test ở Bước 4 đạt.

```bash
gcloud run services update-traffic "$S" --to-revisions="$NEW=100"

# Xác nhận qua domain công khai (Cloudflare Worker -> Cloud Run)
curl -fsS https://dev-sites.tradiekite.com.au/health \
  | python3 -c 'import json,sys; d=json.load(sys.stdin); assert d["status"]=="ok" and d["checks"]["postgres"]=="ok"'
test "$(curl -sS -o /dev/null -w '%{http_code}' https://dev-sites.tradiekite.com.au/v1/me)" = 401
test "$(curl -sS -o /dev/null -w '%{http_code}' https://dev-sites.tradiekite.com.au/v1/sites)" = 404
# Xác nhận direct *.run.app vẫn bị chặn
test "$(curl -sS -o /dev/null -w '%{http_code}' https://tm-business-temp-i6xrytjl7q-ts.a.run.app/health)" = 403
```

---

## 6. Cập nhật Cloudflare Worker `tradiekite-dev-sites` (khi sửa proxy)

Source Worker nằm tại [dev-sites-worker.mjs](../tradie-kite-business/panel/cloudflare/dev-sites-worker.mjs).

```bash
cat > "$D/wrangler.toml" <<'TOML'
name = "tradiekite-dev-sites"
main = "dev-sites-worker.mjs"
compatibility_date = "2026-12-01"
workers_dev = false
preview_urls = false

routes = [
  { pattern = "dev-sites.tradiekite.com.au", custom_domain = true }
]

[vars]
EXPECTED_HOST = "dev-sites.tradiekite.com.au"
PANEL_ORIGIN_URL = "https://tm-business-temp-i6xrytjl7q-ts.a.run.app"
ALLOWED_REDIRECT_ORIGINS = "https://dev.tradiekite.com.au,https://dev-api.tradiekite.com.au"
TOML
cp tradie-kite-business/panel/cloudflare/dev-sites-worker.mjs "$D/dev-sites-worker.mjs"
npx wrangler deploy --config "$D/wrangler.toml"
```

Nếu cần đặt lại secret cho Worker (pipe trực tiếp từ Secret Manager, không ghi ra file):

```bash
gcloud secrets versions access latest --secret=tm-business-temp-env \
  | python3 -c 'import json,sys; print(json.load(sys.stdin)["PANEL_ORIGIN_SECRET"], end="")' \
  | npx wrangler secret put PANEL_ORIGIN_SECRET --name tradiekite-dev-sites
```

---

## 7. Rollback nhanh

### Rollback Business Panel (`tm-business-temp`)
```bash
gcloud run services update-traffic tm-business-temp --to-revisions="$OLD=100"
```

### Rollback Core API (`tm-core-temp`) hoặc Web Dev (`tm-web-temp`)
Kiểm tra revision hiện hành và bản cần khôi phục trước khi chuyển. Chuyển lại lưu lượng không hoàn tác migration.
```bash
# Core API về revision trước TRAD-264 (secret v8)
gcloud run services update-traffic tm-core-temp --to-revisions=tm-core-temp-00050-des=100

# Web Dev về revision trước TRAD-242
gcloud run services update-traffic tm-web-temp --to-revisions=tm-web-temp-00009-mej=100

# Cloudflare Worker (nếu cần)
npx wrangler rollback --name tradiekite-dev-sites
```

---

## 8. Dọn tài nguyên tạm (luôn chạy sau deploy hoặc khi hủy)

```bash
gcloud run services update-traffic "$S" --remove-tags="$CANDIDATE"
gcloud storage buckets remove-iam-policy-binding "gs://$BUCKET" \
  --member="serviceAccount:$B" --role=roles/storage.objectViewer --condition="$COND" >/dev/null
gcloud artifacts repositories remove-iam-policy-binding "$S" --location="$R" \
  --member="serviceAccount:$B" --role=roles/artifactregistry.writer >/dev/null
gcloud iam service-accounts delete "$B" --quiet
gcloud storage rm -r "gs://$BUCKET/$NAME" >/dev/null 2>&1 || true
rm -rf "$D"
```

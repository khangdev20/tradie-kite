# Deploy Core API lên Google Cloud Run (dev)

Dùng CLI để cập nhật service hiện có. Chạy từng khối trong **cùng một phiên Bash mới**, từ thư mục gốc repo. Dừng khi có lỗi. Không cần Docker local hay CI/CD. Các lệnh tạo tài nguyên tạm, build và chạy revision có thể phát sinh phí.

| Thành phần | Cấu hình được kiểm tra ngày 02/01/2027 |
|---|---|
| GCP | `project-0054b952-b787-4bd8-bf5`, Sydney, dùng chung với Greenglish |
| Cloud Run | `tm-core-temp`, revision `tm-core-temp-00053-bup`, container `api` và `redis`, 0–1 instance |
| URL công khai | [Swagger](https://dev-api.tradiekite.com.au/docs/) · [Health](https://dev-api.tradiekite.com.au/health) |
| Đường đi | Cloudflare Worker `tradiekite-dev-api` → `https://tm-core-temp-461926091537.australia-southeast1.run.app` |
| Secret Manager | `tm-core-temp-env`, JSON mount tại `/secrets/core/env.json`, version 8 |
| Runtime | `NODE_ENV=development`, `AUTH_DEV_MOCK=0`, `JOB_COMMAND_MODE=strict`, `BETTER_AUTH_URL=https://dev-api.tradiekite.com.au` |

Cả hai URL đều public. Route riêng vẫn cần đăng nhập. Giữ nguyên IAM, domain và sidecar khi cập nhật. Redis ở `127.0.0.1:6379` mất dữ liệu khi thay instance. Không có queue worker riêng. Email console bị chặn trong image dev. Không dùng quy trình này cho production.

[TRAD-242](qa/2027-01-01-dev-release-phase-3b3c/index.html) đã triển khai `5449001` sau khi áp dụng `0025`–`0035` trên Core dev. Đợt deploy `tm-core-temp-00045-xal` (`723e794`) đã áp dụng thêm `0036`–`0037` (tổng 38/38 migration khớp nhật ký, rollback baseline `tm-core-temp-00042-ted`).

[TRAD-263](qa/2027-01-02-core-dev-0038-a1-a4/index.html) đã đưa `1745035` lên `tm-core-temp-00050-des` ngày 02/01/2027. Nhật ký khớp 39/39 đến `0038`. Lệnh đổi trạng thái từ app cũ thiếu phiên bản, hồ sơ hoặc khóa sẽ nhận 422. Giữ `tm-core-temp-00045-xal` để quay lui đợt này. Khi quay lui traffic, giữ cột nullable và nhật ký migration.

[TRAD-264](qa/2027-01-02-web-sign-in-cookie/index.html) đã đưa bản vá phiên đăng nhập `def3e9d` lên `tm-core-temp-00053-bup`. Khi kiểm tra Web → Panel, thử cả trường hợp còn cookie cũ của riêng Core. Xác nhận đúng tài khoản sau khi tải lại và 401 sau đăng xuất. Bản quay lui gần nhất là `tm-core-temp-00050-des`. Không có migration mới trong đợt này.

## 1. Chọn nguồn và kiểm tra đích

Cần Node 24, npm, Git, Python 3, curl, gcloud đã đăng nhập. Chỉ cần 1Password CLI khi đổi secret. Tài khoản deploy cần quyền build, quản lý service account tạm, IAM ở bucket và repository, cập nhật Cloud Run và sử dụng service account. Không cấp thêm quyền cho tài khoản mặc định của project.

```bash
set -euo pipefail
export CLOUDSDK_CORE_PROJECT=project-0054b952-b787-4bd8-bf5
export CLOUDSDK_RUN_REGION=australia-southeast1
P=$CLOUDSDK_CORE_PROJECT
R=$CLOUDSDK_RUN_REGION
S=tm-core-temp
D=$(mktemp -d)
TAG=$(git rev-parse --short HEAD)-$(date -u +%Y%m%d%H%M%S)
IMAGE="$R-docker.pkg.dev/$P/$S/$S:$TAG"
gcloud auth list --filter=status:ACTIVE
gcloud run services describe "$S" --format='yaml(status.traffic,spec.template.spec.serviceAccountName,spec.template.spec.volumes)'
OLD=$(gcloud run services describe "$S" --format=json | python3 -c '
import sys,json
s=json.load(sys.stdin)
active=[t for t in s["status"]["traffic"] if t.get("percent")==100]
assert len(active)==1, "Check traffic split manually"
print(active[0]["revisionName"])')
echo "Rollback revision: $OLD"
git log -1 --oneline
git status --short
```

Ghi lại `OLD` trước khi tiếp tục. Nếu traffic đang chia nhiều revision, giữ nguyên và kiểm tra kế hoạch rollout. Biến GCP chỉ có hiệu lực trong shell này.

**Bản build dưới đây chỉ lấy HEAD đã commit.** Kiểm tra thay đổi local trước, đặc biệt khi code đang chạy đã được deploy từ working tree. Đừng deploy HEAD cũ làm mất thay đổi trên dev. So sánh migration với DB đích và [ghi chú migration](../tradie-kite-api/drizzle/MIGRATION_NOTES.md). Nếu thiếu schema, xử lý riêng trước khi chuyển traffic. Lệnh kiểm tra migration không xác nhận trạng thái DB. API yêu cầu role hạn chế `tm_core_runtime` khi boot.

## 2. Build và test trong thư mục riêng

Dockerfile trong thư mục API không đóng gói đủ npm workspaces và bootstrap đọc secret của service này. Dùng lockfile ở root. Chỉ gửi mã đã biên dịch và manifest lên Cloud Build.

```bash
mkdir "$D/src" "$D/image"
git archive HEAD | tar -x -C "$D/src"
(
  cd "$D/src"
  npm ci -w packages/domain -w packages/contracts -w tradie-kite-api
  npm run check:migrations
  npm run build -w packages/domain
  npm run build -w packages/contracts
  npm run type-check -w tradie-kite-api
  npm test -w tradie-kite-api
  npm run build -w tradie-kite-api
  cp package.json package-lock.json "$D/image/"
  for w in packages/domain packages/contracts tradie-kite-api; do
    mkdir -p "$D/image/$w"
    cp -R "$w/dist" "$w/package.json" "$D/image/$w/"
  done
  cp packages/domain/trade-specialties.json "$D/image/packages/domain/"
)
cat > "$D/image/bootstrap.cjs" <<'JS'
const fs = require('node:fs')
const info = console.info
console.info = (...args) => { if (args[0] !== '[email:console]') info(...args) }
Object.assign(process.env, JSON.parse(fs.readFileSync('/secrets/core/env.json', 'utf8')))
process.env.AUTH_DEV_MOCK = '0'
process.env.DIRECT_DATABASE_URL = process.env.DATABASE_URL
JS
cat > "$D/image/Dockerfile" <<'DOCKER'
FROM node:24-bookworm-slim
WORKDIR /app
COPY --chown=node:node . .
RUN npm ci --omit=dev --no-audit --no-fund -w packages/domain -w packages/contracts -w tradie-kite-api
USER node
WORKDIR /app/tradie-kite-api
RUN test -r /app/bootstrap.cjs && test -r dist/server.js && node -e "require.resolve('fastify')"
CMD ["node","--require","../bootstrap.cjs","dist/server.js"]
DOCKER
(cd "$D/image" && gcloud meta list-files-for-upload)
```

Kiểm tra danh sách upload. Không có `.env`, token, private key, source mobile hoặc web. Các test cần DB riêng có thể bị skip. Không trỏ test vào Neon dev.

## 3. Build image bằng Cloud Build

Dùng [service account build riêng](https://docs.cloud.google.com/build/docs/securing-builds/configure-user-specified-service-accounts). Mỗi lần tạo một tên mới. Giới hạn quyền đọc vào đúng prefix tạm trong bucket có sẵn. Nếu IAM chưa đồng bộ, đợi rồi chạy lại lệnh lỗi. Giữ lại các biến để dọn ở bước 6.

```bash
BUCKET="${P}_${R}_cloudbuild"
NAME=tm-build-$(date +%s)
B="$NAME@$P.iam.gserviceaccount.com"
COND="expression=resource.name.startsWith('projects/_/buckets/$BUCKET/objects/$NAME/'),title=$NAME"
gcloud iam service-accounts create "$NAME"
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

Chế độ này không lưu log Docker. Nếu build lỗi, xem trạng thái từng step bằng `gcloud builds describe BUILD_ID --region="$R"` và kiểm tra lại build local. Chỉ deploy khi build thành công.

## 4. Secret local và revision thử

Mặc định giữ nguyên phiên bản secret đang mount. Chỉnh `.env` trên máy không tự cập nhật Cloud Run.

```bash
SECRET_FLAGS=()
```

**Tùy chọn, chỉ chạy khi cần đồng bộ lại env local.** Rà soát tên biến trong `tradie-kite-api/.env` trước. Dùng đúng vault dev, không bật shell tracing. Khối sau chỉ gửi JSON qua stdin. Cloud Run tự đặt PORT. Không đưa credential migration vào runtime. Kiểm tra riêng URL web, callback OAuth và webhook vì localhost trên Cloud Run không trỏ về máy cá nhân.

```bash
VERSION=$(
  cd tradie-kite-api
  op run --env-file=.env -- node -e '
    const keys = Object.keys(require("node:util").parseEnv(require("node:fs").readFileSync(".env","utf8")))
    const skip = new Set(["PORT","NODE_ENV","AUTH_DEV_MOCK","DIRECT_DATABASE_URL","BETTER_AUTH_URL","REDIS_URL"])
    const out = {}
    for (const key of keys) {
      if (skip.has(key)) continue
      const value = process.env[key]
      if (value?.startsWith("op://")) throw Error(key)
      if (value) out[key] = value
    }
    if (!out.DATABASE_URL || !out.JWT_SECRET) throw Error("Missing dev credentials")
    const result = require("node:child_process").spawnSync("gcloud",
      ["secrets","versions","add","tm-core-temp-env","--data-file=-","--format=value(name.basename())"],
      {input:JSON.stringify(out),encoding:"utf8",stdio:["pipe","pipe","inherit"]})
    if (result.status !== 0) process.exit(1)
    require("node:fs").writeFileSync(process.argv[1],result.stdout.trim(),{mode:0o600})
  ' "$D/version"
  cat "$D/version"
)
[[ "$VERSION" =~ ^[0-9]+$ ]]
SECRET_FLAGS=(--update-secrets="/secrets/core/env.json=tm-core-temp-env:$VERSION")
```

Tạo revision thử. URL tag cũng public, dùng chung DB dev. Không ghi dữ liệu thử vào tài khoản thật.

```bash
CANDIDATE=check-$(date +%s)
gcloud run services update "$S" --no-traffic --tag="$CANDIDATE" \
  --container=api --image="$IMAGE" ${SECRET_FLAGS[@]+"${SECRET_FLAGS[@]}"}
gcloud run services describe "$S" --format=json > "$D/service.json"
read -r NEW URL < <(python3 - "$D/service.json" "$CANDIDATE" <<'PY'
import json,sys
t=next(t for t in json.load(open(sys.argv[1]))["status"]["traffic"] if t.get("tag")==sys.argv[2])
print(t["revisionName"],t["url"])
PY
)
echo "$NEW $URL"
smoke_core_api() {
  curl -fsS "$1/health" | python3 -c 'import json,sys; assert json.load(sys.stdin)["data"]["status"]=="ok"'
  curl -fsS "$1/docs/json" | python3 -c 'import json,sys; print(len(json.load(sys.stdin)["paths"]), "paths")'
  test "$(curl -sS -o /dev/null -w "%{http_code}" "$1/api/v1/jobs")" = 401
}
smoke_core_api "$URL"
```

## 5. Chuyển traffic và rollback

Chỉ chuyển khi smoke test thành công và revision đang phục vụ vẫn là `OLD`. Xem [hướng dẫn traffic của Cloud Run](https://docs.cloud.google.com/run/docs/rollouts-rollbacks-traffic-migration).

```bash
gcloud run services describe "$S" --format='yaml(status.traffic)'
gcloud run services update-traffic "$S" --to-revisions="$NEW=100"
smoke_core_api https://dev-api.tradiekite.com.au
```

**Chỉ khi cần rollback** dùng tên revision đã lưu. Nếu shell đã đóng, khôi phục biến project, region, service và `OLD` từ ghi chú trước deploy. Không lấy lại `OLD` từ traffic hiện tại.

```bash
gcloud run services update-traffic "$S" --to-revisions="$OLD=100"
smoke_core_api https://dev-api.tradiekite.com.au
```

Rollback traffic không hoàn tác migration hay dữ liệu đã ghi. Giữ image và secret version của bản cũ. Nếu lỗi khởi động, kiểm tra version secret, role DB, Redis và log bằng `gcloud run services logs read "$S" --limit=40`. Không chia sẻ log thô chứa dữ liệu nhạy cảm.

## 6. Dọn tài nguyên tạm

Dọn cả khi hủy deploy. Chỉ chạy từng lệnh cho tài nguyên đã tạo ở lần này. Xóa tag thử sau khi đã chuyển traffic hoặc quyết định bỏ revision thử.

```bash
gcloud run services update-traffic "$S" --remove-tags="$CANDIDATE"
gcloud storage buckets remove-iam-policy-binding "gs://$BUCKET" \
  --member="serviceAccount:$B" --role=roles/storage.objectViewer --condition="$COND" >/dev/null
gcloud storage rm "gs://$BUCKET/${NAME:?}/*.tgz"
gcloud artifacts repositories remove-iam-policy-binding "$S" --location="$R" \
  --member="serviceAccount:$B" --role=roles/artifactregistry.writer >/dev/null
gcloud iam service-accounts delete "$B"
echo "Thư mục build local cần dọn sau khi kiểm tra: $D"
```

Thoát phiên Bash để bỏ cấu hình GCP tạm. Không xóa bucket, repository, tài khoản runtime, secret hoặc Worker Cloudflare.

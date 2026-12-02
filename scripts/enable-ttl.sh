#!/bin/sh
# 체크인·커피챗 요청 기록을 만료 후 자동 삭제 (Firestore TTL: 만료 시각 후 보통 24시간 안에 삭제).
# 한 번만 실행하면 됨. 먼저: gcloud auth login
set -e
PROJECT=gen-lang-client-0751433140
DB=ai-studio-83469dda-d152-4d67-83ea-b50033ec8101
for COL in checkins chat_requests; do
  gcloud firestore fields ttls update expiresAt --collection-group="$COL" --enable-ttl \
    --database="$DB" --project="$PROJECT" --async
done
gcloud firestore fields ttls list --database="$DB" --project="$PROJECT"

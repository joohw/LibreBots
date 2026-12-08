#!/bin/bash
set -e

API_URL="${API_URL:-http://localhost:3000}"

echo "=== Multi-Agent Platform Smoke Test ==="
echo "API URL: $API_URL"
echo ""

echo "1. Health check..."
curl -s "$API_URL/api/health" | jq .
echo ""

echo "2. Creating a role..."
ROLE_RESPONSE=$(curl -s -X POST "$API_URL/api/roles" \
  -H "Content-Type: application/json" \
  -d '{"name":"Test Role","persona":"A test role for smoke testing"}')
echo "$ROLE_RESPONSE" | jq .
ROLE_ID=$(echo "$ROLE_RESPONSE" | jq -r .id)
echo "Role ID: $ROLE_ID"
echo ""

echo "3. Listing roles..."
curl -s "$API_URL/api/roles" | jq .
echo ""

echo "4. Creating a bot..."
BOT_RESPONSE=$(curl -s -X POST "$API_URL/api/bots" \
  -H "Content-Type: application/json" \
  -d "{\"name\":\"TestBot\",\"roleId\":\"$ROLE_ID\",\"runtimeType\":\"echo\"}")
echo "$BOT_RESPONSE" | jq .
BOT_ID=$(echo "$BOT_RESPONSE" | jq -r .id)
echo "Bot ID: $BOT_ID"
echo ""

echo "5. Listing bots..."
curl -s "$API_URL/api/bots" | jq .
echo ""

echo "6. Creating a channel..."
CHANNEL_RESPONSE=$(curl -s -X POST "$API_URL/api/channels" \
  -H "Content-Type: application/json" \
  -d '{"name":"test-channel"}')
echo "$CHANNEL_RESPONSE" | jq .
CHANNEL_ID=$(echo "$CHANNEL_RESPONSE" | jq -r .id)
echo "Channel ID: $CHANNEL_ID"
echo ""

echo "7. Adding bot to channel..."
curl -s -X POST "$API_URL/api/channels/$CHANNEL_ID/members" \
  -H "Content-Type: application/json" \
  -d "{\"botId\":\"$BOT_ID\"}" | jq .
echo ""

echo "8. Listing channel members..."
curl -s "$API_URL/api/channels/$CHANNEL_ID/members" | jq .
echo ""

echo "9. Starting bot..."
curl -s -X POST "$API_URL/api/bots/$BOT_ID/start" | jq .
echo ""

echo "10. Waiting for bot to start (5 seconds)..."
sleep 5
echo ""

echo "11. Checking bot status..."
curl -s "$API_URL/api/bots/$BOT_ID" | jq .
echo ""

echo "12. Checking bot health..."
curl -s "$API_URL/api/bots/$BOT_ID/health" | jq .
echo ""

echo "13. Posting a message with @mention..."
curl -s -X POST "$API_URL/api/channels/$CHANNEL_ID/messages" \
  -H "Content-Type: application/json" \
  -d "{\"authorBotId\":\"$BOT_ID\",\"content\":\"Hello @$BOT_ID, can you echo this?\"}" | jq .
echo ""

echo "14. Waiting for response (3 seconds)..."
sleep 3
echo ""

echo "15. Getting channel messages..."
curl -s "$API_URL/api/channels/$CHANNEL_ID/messages" | jq .
echo ""

echo "16. Stopping bot..."
curl -s -X POST "$API_URL/api/bots/$BOT_ID/stop" | jq .
echo ""

echo "=== Smoke test complete! ==="
echo ""
echo "Summary:"
echo "  - Role ID: $ROLE_ID"
echo "  - Bot ID: $BOT_ID"
echo "  - Channel ID: $CHANNEL_ID"
echo ""
echo "You can now test via the web UI at http://localhost:5173"

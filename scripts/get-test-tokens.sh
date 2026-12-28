#!/bin/bash
# Gives a local user test ICP and CHAT: looks up their user id (the account their wallet reads) by username
# in the user_index, then sends to it.
#
# Usage: ./scripts/get-test-tokens.sh <username> [ICP CLI identity, "default" if not given]

USERNAME=$1
IDENTITY=${2:-default}

if [ -z "$USERNAME" ]
then
  echo "Usage: ./scripts/get-test-tokens.sh <username> [ICP CLI identity]"
  exit 1
fi

SCRIPT=$(readlink -f "$0")
SCRIPT_DIR=$(dirname "$SCRIPT")
cd $SCRIPT_DIR/..

USER_ID=$(./scripts/local-call.sh $IDENTITY user_index user "(record { user_id = null; username = opt \"$USERNAME\" })" --query \
  | grep -o 'user_id = principal "[^"]*"' | head -n1 | cut -d'"' -f2)
if [ -z "$USER_ID" ]
then
  echo "No user called $USERNAME"
  exit 1
fi

echo "$USERNAME is $USER_ID"
./scripts/get-test-icp.sh $USER_ID $IDENTITY || exit 1
./scripts/get-test-chat-tokens.sh $USER_ID $IDENTITY || exit 1

#!/bin/sh
set -euo pipefail

BUCKET=tablio-receipts
QUEUE=receipt-processing
REGION=${AWS_DEFAULT_REGION:-us-east-1}

awslocal s3api create-bucket --bucket "$BUCKET" --region "$REGION" --create-bucket-configuration LocationConstraint="$REGION"
awslocal sqs create-queue --queue-name "$QUEUE"

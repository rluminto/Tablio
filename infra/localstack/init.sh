#!/bin/bash

# Create S3 bucket for receipts
awslocal s3 mb s3://tablio-receipts

# Set CORS policy on bucket
awslocal s3api put-bucket-cors --bucket tablio-receipts --cors-configuration '{
  "CORSRules": [
    {
      "AllowedHeaders": ["*"],
      "AllowedMethods": ["GET", "PUT", "POST", "DELETE"],
      "AllowedOrigins": ["*"],
      "ExposeHeaders": ["ETag"]
    }
  ]
}'

# Create SQS queue for receipt processing
awslocal sqs create-queue --queue-name receipt-processing

echo "LocalStack initialized: S3 bucket and SQS queue created"

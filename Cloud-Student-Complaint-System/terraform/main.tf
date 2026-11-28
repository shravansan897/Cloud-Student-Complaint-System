resource "aws_s3_bucket" "frontend" {
  bucket = "cloud-student-complaint-system-frontend"

  tags = {
    Name        = "Student Complaint System Frontend"
    Project     = "Student Complaint Request Management System"
    Environment = "Development"
    ManagedBy   = "Terraform"
  }
}
# =====================================================
# 2. S3 STATIC WEBSITE HOSTING
# =====================================================

resource "aws_s3_bucket_website_configuration" "frontend_website" {

  bucket = aws_s3_bucket.frontend.id

  index_document {
    suffix = "index.html"
  }

  error_document {
    key = "index.html"
  }

}
# =====================================================
# 3. CONFIGURE PUBLIC ACCESS FOR STATIC WEBSITE
# =====================================================

resource "aws_s3_bucket_public_access_block" "frontend_public_access" {

  bucket = aws_s3_bucket.frontend.id

  block_public_acls  = true
  ignore_public_acls = true

  block_public_policy     = false
  restrict_public_buckets = false

}


# =====================================================
# 4. ALLOW PUBLIC READ ACCESS TO WEBSITE FILES
# =====================================================

resource "aws_s3_bucket_policy" "frontend_website_policy" {

  bucket = aws_s3_bucket.frontend.id

  depends_on = [
    aws_s3_bucket_public_access_block.frontend_public_access
  ]

  policy = jsonencode({

    Version = "2012-10-17"

    Statement = [
      {
        Sid    = "PublicReadWebsiteFiles"
        Effect = "Allow"

        Principal = "*"

        Action = [
          "s3:GetObject"
        ]

        Resource = [
          "${aws_s3_bucket.frontend.arn}/*"
        ]
      }
    ]
  })
}
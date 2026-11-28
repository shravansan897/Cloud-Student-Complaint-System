import json
import uuid
import boto3
import logging

from boto3.dynamodb.conditions import Attr
from botocore.exceptions import ClientError
from datetime import datetime, timezone


# =====================================================
# 1. CONFIGURATION AND AWS SERVICES
# =====================================================

logger = logging.getLogger()
logger.setLevel(logging.INFO)

dynamodb = boto3.resource("dynamodb")

table = dynamodb.Table("student-complaints")


# =====================================================
# 2. STANDARD API RESPONSE
# =====================================================

def response(status_code, message):

    return {
        "statusCode": status_code,

        "headers": {
            "Content-Type": "application/json"
        },

        "body": json.dumps(message)
    }


# =====================================================
# 3. READ AMAZON COGNITO USER GROUPS
# =====================================================

def get_user_groups(claims):

    groups = claims.get("cognito:groups", [])

    # Cognito groups provided as a Python list.
    if isinstance(groups, list):
        return groups

    # API Gateway can represent groups as a string.
    if isinstance(groups, str):

        # Example: '["Students"]'
        try:

            parsed = json.loads(groups)

            if isinstance(parsed, list):
                return parsed

        except (json.JSONDecodeError, TypeError):
            pass

        # Also supports '[Students]' and 'Students,Admins'.
        return [
            group.strip().strip('[]"\' ')
            for group in groups.split(",")
            if group.strip()
        ]

    return []


# =====================================================
# 4. READ AND VALIDATE JSON REQUEST BODY
# =====================================================

def parse_request_body(event):

    try:

        body = json.loads(event.get("body") or "{}")

    except (json.JSONDecodeError, TypeError):

        return None

    if not isinstance(body, dict):

        return None

    return body


# =====================================================
# 5. RETRIEVE COMPLAINTS FROM DYNAMODB
# =====================================================

def retrieve_complaints(student_id=None):

    complaints = []

    scan_kwargs = {}

    # Students can retrieve only their own complaints.
    # Administrators use no student filter.
    if student_id is not None:

        scan_kwargs["FilterExpression"] = (
            Attr("student_id").eq(student_id)
        )

    # DynamoDB Scan may return multiple pages.
    while True:

        result = table.scan(**scan_kwargs)

        complaints.extend(
            result.get("Items", [])
        )

        last_key = result.get("LastEvaluatedKey")

        if not last_key:
            break

        scan_kwargs["ExclusiveStartKey"] = last_key

    # Newest complaints appear first.
    complaints.sort(
        key=lambda item: item.get("created_at", ""),
        reverse=True
    )

    return complaints


# =====================================================
# 6. MAIN AWS LAMBDA HANDLER
# =====================================================

def lambda_handler(event, context):

    # -------------------------------------------------
    # IDENTIFY HTTP REQUEST METHOD
    # -------------------------------------------------

    method = (
        event.get("requestContext", {})
        .get("http", {})
        .get("method")
    )

    # -------------------------------------------------
    # READ VERIFIED COGNITO USER CLAIMS
    # -------------------------------------------------

    claims = (
        event.get("requestContext", {})
        .get("authorizer", {})
        .get("jwt", {})
        .get("claims", {})
    )

    user_id = claims.get("sub")

    groups = get_user_groups(claims)

    is_student = "Students" in groups

    is_admin = "Admins" in groups

    # -------------------------------------------------
    # REQUIRE AN AUTHENTICATED USER
    # -------------------------------------------------

    if not user_id:

        return response(403, {
            "message": "Authentication is required."
        })

    # =================================================
    # POST: STUDENT SUBMITS A NEW COMPLAINT
    # =================================================

    if method == "POST":

        # Only students can submit complaints.
        if not is_student:

            return response(403, {
                "message": "Only authenticated students can submit complaints."
            })

        body = parse_request_body(event)

        if body is None:

            return response(400, {
                "message": "Request body must be a valid JSON object."
            })

        title = body.get("title")

        description = body.get("description")

        category = body.get("category")

        # -------------------------------------------------
        # VALIDATE REQUIRED FIELDS
        # -------------------------------------------------

        if not all(
            isinstance(value, str) and value.strip()
            for value in [title, description, category]
        ):

            return response(400, {
                "message": "Title, description and category are required."
            })

        title = title.strip()

        description = description.strip()

        category = category.strip()

        # Match the frontend character limits.
        if len(title) > 100:

            return response(400, {
                "message": "Complaint title cannot exceed 100 characters."
            })

        if len(description) > 2000:

            return response(400, {
                "message": "Complaint description cannot exceed 2000 characters."
            })

        # -------------------------------------------------
        # GENERATE UNIQUE COMPLAINT IDENTIFIER
        # -------------------------------------------------

        complaint_id = str(uuid.uuid4())

        # -------------------------------------------------
        # PREPARE DYNAMODB RECORD
        # -------------------------------------------------

        complaint = {

            "complaint_id": complaint_id,

            "student_id": user_id,

            "title": title,

            "description": description,

            "category": category,

            "status": "Pending",

            "created_at": datetime.now(
                timezone.utc
            ).isoformat()

        }

        # -------------------------------------------------
        # SAVE COMPLAINT IN DYNAMODB
        # -------------------------------------------------

        try:

            table.put_item(
                Item=complaint
            )

        except ClientError:

            logger.exception(
                "Failed to save complaint to DynamoDB."
            )

            return response(500, {
                "message": "Unable to submit complaint. Please try again."
            })

        return response(201, {

            "message": "Complaint submitted successfully!",

            "complaint_id": complaint_id,

            "status": "Pending"

        })

    # =================================================
    # GET: STUDENT / ADMIN RETRIEVES COMPLAINTS
    # =================================================

    if method == "GET":

        # Only members of recognized Cognito groups
        # are permitted to retrieve complaints.
        if not is_student and not is_admin:

            return response(403, {
                "message": "You do not have permission to view complaints."
            })

        try:

            # -------------------------------------------------
            # ADMIN: RETRIEVE ALL STUDENT COMPLAINTS
            # -------------------------------------------------

            if is_admin:

                complaints = retrieve_complaints()

                return response(200, {

                    "message": "All student complaints retrieved successfully.",

                    "role": "Admin",

                    "total": len(complaints),

                    "complaints": complaints

                })

            # -------------------------------------------------
            # STUDENT: RETRIEVE ONLY OWN COMPLAINTS
            # -------------------------------------------------

            complaints = retrieve_complaints(
                student_id=user_id
            )

            return response(200, {

                "message": "Your complaints retrieved successfully.",

                "role": "Student",

                "total": len(complaints),

                "complaints": complaints

            })

        except ClientError:

            logger.exception(
                "Failed to retrieve complaints from DynamoDB."
            )

            return response(500, {
                "message": "Unable to retrieve complaints."
            })

    # =================================================
    # PUT: ADMIN UPDATES COMPLAINT STATUS
    # =================================================

    if method == "PUT":

        # Only administrators can update complaint status.
        if not is_admin:

            return response(403, {
                "message": "Only administrators can update complaint status."
            })

        body = parse_request_body(event)

        if body is None:

            return response(400, {
                "message": "Request body must be a valid JSON object."
            })

        complaint_id = body.get("complaint_id")

        new_status = body.get("status")

        # -------------------------------------------------
        # ALLOWED STATUS VALUES
        # -------------------------------------------------

        allowed_statuses = [

            "Pending",

            "In Progress",

            "Approved",

            "Completed"

        ]

        # -------------------------------------------------
        # VALIDATE COMPLAINT ID
        # -------------------------------------------------

        if (
            not isinstance(complaint_id, str)
            or not complaint_id.strip()
        ):

            return response(400, {
                "message": "A valid complaint ID is required."
            })

        complaint_id = complaint_id.strip()

        try:

            uuid.UUID(complaint_id)

        except (ValueError, AttributeError):

            return response(400, {
                "message": "Complaint ID must be a valid UUID."
            })

        # -------------------------------------------------
        # VALIDATE COMPLAINT STATUS
        # -------------------------------------------------

        if new_status not in allowed_statuses:

            return response(400, {
                "message": "Invalid complaint status."
            })

        # -------------------------------------------------
        # UPDATE EXISTING DYNAMODB RECORD
        # -------------------------------------------------

        try:

            result = table.update_item(

                Key={
                    "complaint_id": complaint_id
                },

                UpdateExpression="SET #status = :status",

                ConditionExpression=(
                    "attribute_exists(complaint_id)"
                ),

                ExpressionAttributeNames={
                    "#status": "status"
                },

                ExpressionAttributeValues={
                    ":status": new_status
                },

                ReturnValues="ALL_NEW"

            )

        except ClientError as error:

            error_code = (
                error.response
                .get("Error", {})
                .get("Code")
            )

            # Prevent creating a new record when
            # the supplied complaint ID does not exist.
            if error_code == "ConditionalCheckFailedException":

                return response(404, {
                    "message": "Complaint not found."
                })

            logger.exception(
                "Failed to update complaint status."
            )

            return response(500, {
                "message": "Unable to update complaint."
            })

        return response(200, {

            "message": "Complaint status updated successfully!",

            "complaint": result["Attributes"]

        })

    # =================================================
    # UNSUPPORTED HTTP METHODS
    # =================================================

    return response(405, {
        "message": "Method not supported."
    })
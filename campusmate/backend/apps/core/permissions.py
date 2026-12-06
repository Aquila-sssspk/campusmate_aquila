from rest_framework.permissions import SAFE_METHODS, BasePermission


class IsStaffRole(BasePermission):
    """Allow access only to users with the university staff role."""

    message = "This action is only available to university staff."

    def has_permission(self, request, view):
        user = request.user
        return bool(user and user.is_authenticated and user.is_staff_role)


class IsStudentRole(BasePermission):
    """Allow access only to users with the student role."""

    message = "This action is only available to students."

    def has_permission(self, request, view):
        user = request.user
        return bool(user and user.is_authenticated and user.is_student)


class IsStaffRoleOrReadOnly(BasePermission):
    """Any authenticated user can read; only staff can write."""

    message = "Only university staff can modify this resource."

    def has_permission(self, request, view):
        user = request.user
        if not (user and user.is_authenticated):
            return False
        return request.method in SAFE_METHODS or user.is_staff_role

from django.contrib import admin
from .models import Project, AttendanceSession, LeaveRequest, WorkLog, Task,Employee

@admin.register(Task)
class TaskAdmin(admin.ModelAdmin):
    list_display = ('title', 'project', 'status', 'priority', 'created_at')
    list_filter = ('status', 'priority', 'project')

@admin.register(Project)
class ProjectAdmin(admin.ModelAdmin):
    list_display = ('name', 'last_used_at', 'created_at')
    search_fields = ('name',)
    ordering = ('-last_used_at', '-created_at')

@admin.register(AttendanceSession)
class AttendanceSessionAdmin(admin.ModelAdmin):
    list_display = ('user', 'project', 'date', 'check_in_time', 'check_out_time')
    list_filter = ('date', 'user')

@admin.register(LeaveRequest)
class LeaveRequestAdmin(admin.ModelAdmin):
    list_display = ('user', 'date', 'status', 'applied_on')
    list_filter = ('status', 'date')

@admin.register(WorkLog)
class WorkLogAdmin(admin.ModelAdmin):
    list_display = ('user', 'project', 'date', 'created_at')
    list_filter = ('date', 'project')
@admin.register(Employee)
class EmployeeAdmin(admin.ModelAdmin):
    list_display = ('user', 'name', 'email', 'phone', 'role')
    search_fields = ('name', 'email', 'user__username')
    list_filter = ('role',)

    fieldsets = (
        ('Account Information', {
            'fields': ('user', 'role')
        }),
        ('Personal Details', {
            'fields': ('name', 'email', 'date_of_birth', 'phone', 'address')
        }),
        ('Bank Details', {
            'fields': ('bank_acc_no', 'bank_name', 'branch', 'ifsc_code'),
            'classes': ('collapse',)  # Hides these fields by default
        }),
    )

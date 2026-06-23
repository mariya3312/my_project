from django.urls import path
from . import views

app_name = 'crm'

urlpatterns = [
    path('login/', views.crm_login, name='login'),
    path('logout/', views.crm_logout, name='logout'),
    path('', views.dashboard, name='dashboard'),
    path('projects/', views.projects_page, name='projects'),
    path('tasks/', views.tasks_page, name='tasks'),
    path('meetings/', views.meetings_page, name='meetings'),
    path('reminders/', views.reminders_page, name='reminders'),
    path('leaves/', views.leaves_page, name='leaves'),
    path('calendar/', views.calendar_page, name='calendar'),
    path('timeline/', views.timeline_page, name='timeline'),
    path('employee/', views.employee_page, name='employee'),
    path('employees/list-view/', views.employee_list_page, name='employee_list'),
    path('projects/<int:pk>/', views.project_detail_page, name='project_detail'),
    path('api/projects/', views.project_list, name='api_projects'),
    path('api/projects/add/', views.add_project, name='api_add_project'),
    path('api/projects/update/<int:pk>/', views.update_project, name='api_update_project'),
    path('api/projects/delete/<int:pk>/', views.delete_project, name='api_delete_project'),
    path('api/projects/<int:pk>/detail/', views.project_details, name='api_project_details'),
    path('api/projects/<int:project_id>/notes/', views.project_notes, name='api_project_notes'),
    path('api/projects/notes/<int:pk>/delete/', views.delete_project_note, name='api_delete_project_note'),
    path('api/projects/<int:project_id>/files/upload/', views.upload_project_file, name='api_upload_project_file'),
    path('api/projects/files/<int:pk>/update/', views.update_project_file, name='api_update_project_file'),
    path('api/projects/files/<int:pk>/delete/', views.delete_project_file, name='api_delete_project_file'),
    
    path('api/attendance/status/', views.attendance_status, name='api_attendance_status'),
    path('api/attendance/toggle/', views.toggle_attendance, name='api_toggle_attendance'),
    path('api/attendance/end/', views.end_attendance, name='api_end_attendance'),
    path('api/attendance/logs/', views.attendance_logs, name='api_attendance_logs'),

    path('api/attendance/update/<int:pk>/', views.update_attendance, name='api_update_attendance'),
    path('api/attendance/delete/<int:pk>/', views.delete_attendance, name='api_delete_attendance'),
    
    path('api/leaves/', views.leave_list, name='api_leaves'),
    path('api/leaves/apply/', views.apply_leave, name='api_apply_leave'),
    path('api/leaves/update/<int:pk>/', views.update_leave_status, name='api_update_leave_status'),
    path('api/leaves/cancel/<int:pk>/', views.cancel_leave, name='api_cancel_leave'),
    
    path('api/tasks/', views.task_list, name='api_tasks'),
    path('api/tasks/add/', views.add_task, name='api_add_task'),
    path('api/tasks/update/<int:pk>/', views.update_task, name='api_update_task'),
    path('api/tasks/toggle/<int:pk>/', views.toggle_task_status, name='api_toggle_task'),
    
    path('api/meetings/', views.meeting_list, name='api_meetings'),
    path('api/meetings/add/', views.add_meeting, name='api_add_meeting'),
    path('api/meetings/update/<int:pk>/', views.update_meeting, name='api_update_meeting'),
    path('api/meetings/notes/<int:pk>/update/', views.update_meeting_notes, name='api_update_meeting_notes'),
    path('api/meetings/delete/<int:pk>/', views.delete_meeting, name='api_delete_meeting'),

    path('api/timeline/', views.timeline_stats, name='api_timeline'),

    path('api/reminders/', views.reminder_list, name='api_reminder_list'),
    path('api/reminders/add/', views.add_reminder, name='api_add_reminder'),
    path('api/reminders/update/<int:pk>/', views.update_reminder, name='api_update_reminder'),
    path('api/reminders/delete/<int:pk>/', views.delete_reminder, name='api_delete_reminder'),
    path('api/reminders/toggle/<int:pk>/', views.toggle_reminder, name='api_toggle_reminder'),
    path('api/calendar/', views.calendar_data, name='api_calendar_data'),
    # ... previous paths ...
    path('api/employee/profile/', views.employee_profile, name='api_employee_profile'),
    path('api/employee/update/', views.employee_update, name='api_employee_update'), # Added comma
   
    path('api/employee/add/', views.employee_add, name='employee_add'),
    path('api/employees/list/', views.api_employee_list, name='api_employee_list'),
    path('api/employees/<int:employee_id>/', views.api_employee_detail, name='employee_detail'),
]

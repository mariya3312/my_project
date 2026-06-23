from django.shortcuts import render, redirect
from django.db import models
from django.http import JsonResponse
from django.contrib.auth.decorators import login_required
from django.views.decorators.http import require_POST
from django.utils import timezone
from .models import Project, AttendanceSession, LeaveRequest, WorkLog, Task, Meeting, ProjectNote, Reminder, ProjectFile,Employee
import os
import json
from datetime import timedelta
from django.contrib.auth import get_user_model, authenticate, login, logout
from django.db.models import Q
from datetime import date

User = get_user_model()

LOGIN_URL = '/crm/login/'
from django.contrib.auth import authenticate, login
from .models import Employee

def crm_login(request):
    error_message = None

    if request.user.is_authenticated:
        return redirect('crm:dashboard')

    if request.method == "POST":
        identifier = request.POST.get("phone_number")
        password = request.POST.get("password")

        user = None

        # Try to find employee first
        employee = Employee.objects.filter(
            Q(phone=identifier) |
            Q(user__username=identifier) |
            Q(user__email=identifier)
        ).select_related('user').first()

        if employee and employee.user:
            user = authenticate(
                request,
                username=employee.user.username,
                password=password
            )

            # Fallback for legacy accounts that were saved with a plain-text password.
            if user is None and employee.user.password == password:
                employee.user.set_password(password)
                employee.user.save(update_fields=['password'])
                user = employee.user
        else:
            # Fallback: Try to authenticate directly by username or email (for superusers without Employee record)
            user = authenticate(
                request,
                username=identifier,
                password=password
            )

        if user and user.is_active:
            login(request, user)
            return redirect('crm:dashboard')

        error_message = "Invalid Phone Number, Username, or Password"

    return render(request, "crm/login.html", {
        "error_message": error_message
    })

def crm_logout(request):
    logout(request)
    return redirect("crm:login")

@login_required(login_url=LOGIN_URL)
def dashboard(request):
    return render(request, 'crm/dashboard.html')

@login_required(login_url=LOGIN_URL)
def project_list(request):
    search = request.GET.get('q', '')
    projects = Project.objects.filter(user=request.user).annotate(
        user_last_checkin=models.Max('attendancesession__check_in_time', filter=models.Q(attendancesession__user=request.user))
    ).order_by(
        models.F('user_last_checkin').desc(nulls_last=True),
        models.F('last_used_at').desc(nulls_last=True),
        '-created_at'
    )
    if search:
        projects = projects.filter(name__icontains=search)
    
    data = [{
        'id': p.id,
        'name': p.name,
        'description': p.description,
        'bug_sheet_url': p.bug_sheet_url,
        'start_date': p.start_date.isoformat() if p.start_date else None,
        'end_date': p.end_date.isoformat() if p.end_date else None,
    } for p in projects]
    return JsonResponse(data, safe=False)

@login_required(login_url=LOGIN_URL)
@require_POST
def add_project(request):
    try:
        data = json.loads(request.body)
        name = data.get('name')
        if not name:
            return JsonResponse({'error': 'Name is required'}, status=400)
            
        project = Project.objects.create(
            user=request.user,
            name=name,
            description=data.get('description', ''),
            bug_sheet_url=data.get('bug_sheet_url', ''),
            start_date=data.get('start_date') if data.get('start_date') else None,
            end_date=data.get('end_date') if data.get('end_date') else None
        )
        return JsonResponse({'status': 'success', 'id': project.id})
    except Exception as e:
        return JsonResponse({'error': str(e)}, status=400)

@login_required(login_url=LOGIN_URL)
@require_POST
def update_project(request, pk):
    try:
        data = json.loads(request.body)
        project = Project.objects.get(pk=pk, user=request.user)
        
        project.name = data.get('name', project.name)
        project.description = data.get('description', project.description)
        project.bug_sheet_url = data.get('bug_sheet_url', project.bug_sheet_url)
        project.start_date = data.get('start_date') if data.get('start_date') else project.start_date
        project.end_date = data.get('end_date') if data.get('end_date') else project.end_date
        project.save()
        
        return JsonResponse({'status': 'success'})
    except Project.DoesNotExist:
        return JsonResponse({'error': 'Project not found'}, status=404)
    except Exception as e:
        return JsonResponse({'error': str(e)}, status=400)

@login_required(login_url=LOGIN_URL)
@require_POST
def delete_project(request, pk):
    try:
        project = Project.objects.get(pk=pk, user=request.user)
        project.delete()
        return JsonResponse({'status': 'success'})
    except Project.DoesNotExist:
        return JsonResponse({'error': 'Project not found'}, status=404)
    except Exception as e:
        return JsonResponse({'error': str(e)}, status=400)

@login_required(login_url=LOGIN_URL)
def attendance_status(request):
    active_session = AttendanceSession.objects.filter(user=request.user, check_out_time__isnull=True).last()
    return JsonResponse({
        'is_checked_in': active_session is not None,
        'project_id': active_session.project.id if active_session and active_session.project else None,
        'project_name': active_session.project.name if active_session and active_session.project else None,
        'task_id': active_session.task.id if active_session and active_session.task else None,
        'task_title': active_session.task.title if active_session and active_session.task else None,
        'check_in_time': timezone.localtime(active_session.check_in_time).isoformat() if active_session else None,
        'notes': active_session.notes if active_session else None
    })

@login_required(login_url=LOGIN_URL)
@require_POST
def toggle_attendance(request):
    try:
        data = json.loads(request.body)
        project_id = data.get('project_id')
        task_id = data.get('task_id')
        new_task_title = data.get('new_task_title')
        
        active_session = AttendanceSession.objects.filter(user=request.user, check_out_time__isnull=True).last()
        
        now = timezone.now()
        if active_session:
            # Check-out logic
            active_session.check_out_time = now
            
            # If a task was associated and the user marked it done
            if active_session.task and data.get('task_completed'):
                active_session.task.status = 'Completed'
                active_session.task.completed_at = now
                active_session.task.save()
            
            if new_task_title:
                # Option to create task on check-out
                project = active_session.project
                task = Task.objects.create(
                    user=request.user,
                    project=project,
                    title=new_task_title,
                    status='Completed' if data.get('new_task_completed') else 'Pending',
                    completed_at=now if data.get('new_task_completed') else None,
                    creator=request.user,
                    assignee=request.user,
                )
                if not active_session.task:
                    active_session.task = task
            
            active_session.save()
            return JsonResponse({'status': 'checked_out'})
        else:
            # Check-in logic
            project = None
            if project_id:
                project = Project.objects.filter(id=project_id, user=request.user).first()
                if project:
                    project.last_used_at = now
                    project.save()
            
            task = None
            if task_id:
                task = Task.objects.filter(id=task_id, user=request.user).first()
            elif new_task_title:
                task = Task.objects.create(
                    user=request.user,
                    project=project,
                    title=new_task_title,
                    status='Pending',
                    creator=request.user,
                    assignee=request.user,
                )

            AttendanceSession.objects.create(
                user=request.user,
                project=project,
                task=task,
                notes=new_task_title if (task_id and new_task_title) else None,
                date=timezone.localtime(now).date(),
                check_in_time=now
            )
            return JsonResponse({'status': 'checked_in'})
    except Exception as e:
        return JsonResponse({'error': str(e)}, status=400)

@login_required(login_url=LOGIN_URL)
def end_attendance(request):
    try:
        active_session = AttendanceSession.objects.filter(user=request.user, check_out_time__isnull=True).last()

        if active_session:
            active_session.check_out_time = timezone.now()
            active_session.save()
            return JsonResponse({'status': 'checked_out'})
        else:
            return JsonResponse({'status': 'not_checked_in'})
    except Exception as e:
        return JsonResponse({'error': str(e)}, status=400)

@login_required(login_url=LOGIN_URL)
@require_POST
def update_attendance(request, pk):
    try:
        data = json.loads(request.body)
        check_in_str = data.get('check_in')
        check_out_str = data.get('check_out')
        check_out_date = data.get('check_out_date')
        
        session = AttendanceSession.objects.get(pk=pk, user=request.user)
        
        if check_in_str:
            now_local = timezone.localtime(session.check_in_time)
            h, m = map(int, check_in_str.split(':'))
            new_in = now_local.replace(hour=h, minute=m, second=0, microsecond=0)
            session.check_in_time = new_in
            
        if check_out_str:
            if check_out_str == 'Active':
                session.check_out_time = None
            else:
                now_local = timezone.localtime(session.check_out_time) if session.check_out_time else timezone.localtime(session.check_in_time)
                h, m = map(int, check_out_str.split(':'))
                
                if check_out_date:
                    year, month, day = map(int, check_out_date.split('-'))
                    new_out = now_local.replace(year=year, month=month, day=day, hour=h, minute=m, second=0, microsecond=0)
                else:
                    new_out = now_local.replace(hour=h, minute=m, second=0, microsecond=0)
                    
                session.check_out_time = new_out
        
        session.save()
        return JsonResponse({'status': 'success'})
    except Exception as e:
        return JsonResponse({'error': str(e)}, status=400)

@login_required(login_url=LOGIN_URL)
@require_POST
def delete_attendance(request, pk):
    try:
        session = AttendanceSession.objects.get(pk=pk, user=request.user)
        session.delete()
        return JsonResponse({'status': 'success'})
    except Exception as e:
        return JsonResponse({'error': str(e)}, status=400)

@login_required(login_url=LOGIN_URL)
def leave_list(request):
    if request.user.is_staff:
        leaves = LeaveRequest.objects.select_related('user').all()
    else:
        leaves = LeaveRequest.objects.select_related('user').filter(user=request.user)

    leaves = leaves.order_by('-applied_on')
    data = [
        {
            'id': l.id,
            'user_id': l.user_id,
            'employee_name': l.user.get_full_name() or l.user.username,
            'employee_email': l.user.email,
            'date': l.date.isoformat(),
            'reason': l.reason,
            'status': l.status,
            'applied_on': l.applied_on.isoformat()
        } for l in leaves
    ]
    return JsonResponse(data, safe=False)

@login_required(login_url=LOGIN_URL)
@require_POST
def apply_leave(request):
    try:
        data = json.loads(request.body)
        date = data.get('date')
        reason = data.get('reason')
        
        if not date or not reason:
            return JsonResponse({'error': 'Missing fields'}, status=400)

        leave_user = request.user
        if request.user.is_staff and data.get('user_id'):
            try:
                leave_user = User.objects.get(id=data.get('user_id'))
            except User.DoesNotExist:
                return JsonResponse({'error': 'Invalid employee'}, status=400)
            
        LeaveRequest.objects.create(
            user=leave_user,
            date=date,
            reason=reason
        )
        return JsonResponse({'status': 'success'})
    except Exception as e:
        return JsonResponse({'error': str(e)}, status=400)
 

@login_required(login_url=LOGIN_URL)
@require_POST
def cancel_leave(request, pk):
    try:
        # Fetch the leave object
        leaves = LeaveRequest.objects.all() if request.user.is_staff else LeaveRequest.objects.filter(user=request.user)
        leave = leaves.get(pk=pk)

        # 1. Status check
        if leave.status != 'Pending':
            return JsonResponse({'error': 'Only pending leave can be cancelled'}, status=400)

        # 2. Date check: Ensure the leave date is in the future
        if leave.date <= date.today():
            return JsonResponse({'error': 'Cannot cancel leave that has already passed or is today'}, status=400)

        # Proceed with cancellation
        leave.status = 'Cancelled'
        leave.save(update_fields=['status'])
        return JsonResponse({'status': 'success', 'new_status': leave.status})

    except LeaveRequest.DoesNotExist:
        return JsonResponse({'error': 'Leave request not found'}, status=404)
    except Exception as e:
        return JsonResponse({'error': str(e)}, status=400)
@login_required(login_url=LOGIN_URL)
@require_POST
def update_leave_status(request, pk):
    if not request.user.is_staff:
        return JsonResponse({'error': 'Admin access required'}, status=403)

    try:
        data = json.loads(request.body)
        status = data.get('status')
        valid_statuses = {choice[0] for choice in LeaveRequest.STATUS_CHOICES}

        if status not in valid_statuses:
            return JsonResponse({'error': 'Invalid leave status'}, status=400)

        leave = LeaveRequest.objects.get(pk=pk)
        leave.status = status
        leave.save(update_fields=['status'])
        return JsonResponse({'status': 'success', 'new_status': leave.status})
    except LeaveRequest.DoesNotExist:
        return JsonResponse({'error': 'Leave request not found'}, status=404)
    except Exception as e:
        return JsonResponse({'error': str(e)}, status=400)

@login_required(login_url=LOGIN_URL)
def work_log_list(request):
    today = timezone.localtime(timezone.now()).date()
    logs = WorkLog.objects.filter(user=request.user, date=today).order_by('-created_at')
    data = [
        {
            'id': log.id,
            'project_name': log.project.name,
            'notes': log.notes,
            'created_at': log.created_at.strftime("%I:%M %p")
        } for log in logs
    ]
    return JsonResponse(data, safe=False)

@login_required(login_url=LOGIN_URL)
@require_POST
def add_work_log(request):
    try:
        data = json.loads(request.body)
        project_id = data.get('project_id')
        notes = data.get('notes')
        
        if not project_id or not notes:
            return JsonResponse({'error': 'Missing fields'}, status=400)
            
        project = Project.objects.get(id=project_id, user=request.user)
        WorkLog.objects.create(
            user=request.user,
            project=project,
            notes=notes,
            date=timezone.localtime(timezone.now()).date()
        )
        return JsonResponse({'status': 'success'})
    except Exception as e:
        return JsonResponse({'error': str(e)}, status=400)

@login_required(login_url=LOGIN_URL)
def timeline_stats(request):
    now_local = timezone.localtime(timezone.now())
    today_start = now_local.replace(hour=0, minute=0, second=0, microsecond=0)
    # Start of the week (Monday)
    week_start = today_start - timedelta(days=now_local.weekday())
    # Start of the month
    month_start = today_start.replace(day=1)
    
    # Check if request user is staff and employee_id is supplied
    target_user = None
    is_all = False
    
    if request.user.is_staff:
        emp_id = request.GET.get('employee_id')
        if emp_id == 'all':
            is_all = True
        elif emp_id:
            try:
                employee = Employee.objects.get(id=emp_id)
                target_user = employee.user
            except Employee.DoesNotExist:
                target_user = request.user
        else:
            is_all = True  # Default to all for staff/admin
    else:
        target_user = request.user
        
    def get_duration(start_date, end_date=None):
        if is_all:
            query = models.Q(check_in_time__gte=start_date)
        else:
            query = models.Q(user=target_user, check_in_time__gte=start_date)
            
        if end_date:
            query &= models.Q(check_in_time__lt=end_date)
        
        sessions = AttendanceSession.objects.filter(query)
        total_seconds = 0
        now_utc = timezone.now()
        for s in sessions:
            end = s.check_out_time if s.check_out_time else now_utc
            start = max(s.check_in_time, start_date)
            if end_date:
                end = min(end, end_date)
            
            if end > start:
                total_seconds += (end - start).total_seconds()
        return total_seconds

    # Daily breakdown for the last 7 days
    daily_breakdown = []
    for i in range(6, -1, -1):
        day = today_start - timedelta(days=i)
        next_day = day + timedelta(days=1)
        daily_breakdown.append({
            'label': day.strftime("%a"),
            'hours': round(get_duration(day, next_day) / 3600, 2)
        })
        
    return JsonResponse({
        'today': get_duration(today_start),
        'week': get_duration(week_start),
        'month': get_duration(month_start),
        'daily_breakdown': daily_breakdown,
        'goals': {
            'today': 8,
            'week': 48,
            'month': 192
        }
    })

@login_required(login_url=LOGIN_URL)
def task_list(request):
    project_id = request.GET.get('project_id')
    task_filter = request.GET.get('filter', 'all')

    # Staff can see all tasks they own or manage; employees should see tasks assigned to them.
    if request.user.is_staff:
        tasks = Task.objects.select_related('project', 'creator', 'assignee').all()
    else:
        tasks = Task.objects.select_related('project', 'creator', 'assignee').filter(
            Q(assignee=request.user) | Q(user=request.user)
        )

    # Filter out tasks without a project (they shouldn't exist, but handle edge case)
    tasks = tasks.filter(project__isnull=False)

    if project_id:
        tasks = tasks.filter(project_id=project_id)

    if task_filter == 'pending':
        tasks = tasks.filter(status='Pending')
    elif task_filter == 'completed':
        tasks = tasks.filter(status='Completed')

    tasks = tasks.order_by('-created_at')
    data = [
        {
            'id': t.id,
            'title': t.title,
            'description': t.description,
            'link': t.link,
            'status': t.status,
            'priority': t.priority,
            'project_name': t.project.name if t.project else None,
            'project_id': t.project.id if t.project else None,
            'created_at': timezone.localtime(t.created_at).strftime("%Y-%m-%d %I:%M %p"),
            'completed_at': timezone.localtime(t.completed_at).strftime("%Y-%m-%d %I:%M %p") if t.completed_at else None,
            'assignee_id': t.assignee_id,
            'assignee_name': t.assignee.get_full_name() or t.assignee.username,
            'creator_name': t.creator.get_full_name() or t.creator.username,
        } for t in tasks
    ]
    return JsonResponse(data, safe=False)
@login_required(login_url=LOGIN_URL)
@require_POST
def add_task(request):
    try:
        data = json.loads(request.body)

        title      = data.get('title')
        project_id = data.get('project_id')

        if not title or not project_id:
            return JsonResponse({'error': 'Project is required'}, status=400)

        project = Project.objects.get(id=project_id)

        # Allow any authenticated user to assign a task to themselves or another valid employee.
        assignee_id = data.get('assignee_id') or data.get('assignee')
        if assignee_id:
            try:
                assignee = User.objects.get(id=assignee_id)
            except User.DoesNotExist:
                return JsonResponse({'error': 'Invalid assignee'}, status=400)
        else:
            assignee = request.user

        task = Task.objects.create(
            title       = title,
            description = data.get('description', ''),
            link        = data.get('link', ''),
            priority    = data.get('priority', 'Medium'),
            project     = project,
            user        = request.user,
            creator     = request.user,
            assignee    = assignee,
        )
        return JsonResponse({'status': 'success', 'id': task.id})

    except Exception as e:
        return JsonResponse({'error': str(e)}, status=400)


@login_required(login_url=LOGIN_URL)
@require_POST
def update_task(request, pk):
    try:
        data = json.loads(request.body)

        title      = data.get('title')
        project_id = data.get('project_id')

        if not title or not project_id:
            return JsonResponse({'error': 'Project and Title are required'}, status=400)

        task         = Task.objects.get(pk=pk)
        task.title   = title
        task.description = data.get('description', '')
        task.link        = data.get('link', '')
        task.priority    = data.get('priority', 'Medium')
        task.project     = Project.objects.get(id=project_id)

        # Allow the creator or staff to reassign the task to another user.
        assignee_id = data.get('assignee_id') or data.get('assignee')
        if assignee_id:
            if request.user.is_staff or task.creator == request.user or task.assignee == request.user:
                try:
                    task.assignee = User.objects.get(id=assignee_id)
                except User.DoesNotExist:
                    return JsonResponse({'error': 'Invalid assignee'}, status=400)

        task.save()
        return JsonResponse({'status': 'success'})

    except Exception as e:
        return JsonResponse({'error': str(e)}, status=400)
@login_required(login_url=LOGIN_URL)
@require_POST
def toggle_task_status(request, pk):
    """
    Toggle task status between Pending and Completed with validation.
    Validates that:
    - Task belongs to the current user
    - Task has required fields (title, project)
    - Completion timestamp is properly set
    """
    try:
        task = Task.objects.filter(pk=pk).filter(
            Q(user=request.user) | Q(assignee=request.user)
        ).first()
        
        if not task:
            return JsonResponse({'error': 'Task not found or unauthorized'}, status=404)
        
        # Validate required fields before allowing status change
        if not task.title or not task.project:
            return JsonResponse({
                'error': 'Task cannot be completed. Ensure title and project are set.',
                'code': 'missing_required_fields'
            }, status=400)
        
        # Validate status transition
        if task.status not in ['Pending', 'Completed']:
            return JsonResponse({
                'error': f'Invalid task status: {task.status}',
                'code': 'invalid_status'
            }, status=400)
        
        # Toggle status with proper validation
        if task.status == 'Pending':
            # Transitioning to Completed
            task.status = 'Completed'
            task.completed_at = timezone.now()
            action = 'completed'
        else:
            # Transitioning back to Pending
            task.status = 'Pending'
            task.completed_at = None
            action = 'reopened'
        
        task.save()
        
        return JsonResponse({
            'status': 'success',
            'new_status': task.status,
            'completed_at': timezone.localtime(task.completed_at).strftime("%Y-%m-%d %I:%M %p") if task.completed_at else None,
            'action': action,
            'message': f'Task {action} successfully'
        })
    except Exception as e:
        return JsonResponse({
            'error': f'Error toggling task status: {str(e)}',
            'code': 'server_error'
        }, status=500)

@login_required(login_url=LOGIN_URL)
def attendance_logs(request):
    date_str = request.GET.get('date')
    start_date_str = request.GET.get('start_date')
    end_date_str = request.GET.get('end_date')
    
    query = models.Q()
    if request.user.is_staff:
        emp_id = request.GET.get('employee_id')
        if emp_id == 'all':
            pass # No user filter, fetch all
        elif emp_id:
            try:
                employee = Employee.objects.get(id=emp_id)
                query &= models.Q(user=employee.user)
            except Employee.DoesNotExist:
                query &= models.Q(user=request.user)
        else:
            # Default to all for staff/admin
            pass
    else:
        query &= models.Q(user=request.user)
    
    if start_date_str and end_date_str:
        query &= models.Q(date__range=[start_date_str, end_date_str])
    elif date_str:
        try:
            from datetime import datetime
            target_date = datetime.strptime(date_str, '%Y-%m-%d').date()
            query &= models.Q(date=target_date)
        except ValueError:
            query &= models.Q(date=timezone.localtime(timezone.now()).date())
    else:
        query &= models.Q(date=timezone.localtime(timezone.now()).date())
        
    sessions = AttendanceSession.objects.filter(query).order_by('-check_in_time')

    data = []
    now_utc = timezone.now()
    for s in sessions:
        end_time_utc = s.check_out_time if s.check_out_time else now_utc
        duration = (end_time_utc - s.check_in_time).total_seconds()
        
        check_in_local = timezone.localtime(s.check_in_time)
        check_out_local = timezone.localtime(s.check_out_time) if s.check_out_time else None
        
        emp_name = "System User"
        if hasattr(s.user, 'employee'):
            emp_name = s.user.employee.name
        else:
            emp_name = s.user.get_full_name() or s.user.username
            
        data.append({
            'id': s.id,
            'employee_name': emp_name,
            'project_name': s.project.name if s.project else 'General',
            'task_title': s.task.title if s.task else (s.notes if s.notes else '-'),
            'date': s.date.isoformat(),
            'check_in': check_in_local.strftime("%I:%M %p"),
            'check_out': check_out_local.strftime("%I:%M %p") if check_out_local else 'Active',
            'check_in_raw': check_in_local.strftime("%H:%M"),
            'check_out_raw': check_out_local.strftime("%H:%M") if check_out_local else None,
            'check_out_date_raw': check_out_local.strftime("%Y-%m-%d") if check_out_local else None,
            'duration': duration,
            'is_active': s.check_out_time is None
        })
    return JsonResponse(data, safe=False)

@login_required(login_url=LOGIN_URL)
def meeting_list(request):
    meetings = Meeting.objects.filter(user=request.user).order_by('-datetime')
    data = [{
        'id': m.id,
        'title': m.title,
        'project_id': m.project.id if m.project else None,
        'project_name': m.project.name if m.project else None,
        'datetime': m.datetime.isoformat(),
        'notes': m.notes
    } for m in meetings]
    return JsonResponse(data, safe=False)

@login_required(login_url=LOGIN_URL)
@require_POST
def add_meeting(request):
    try:
        data = json.loads(request.body)
        project_id = data.get('project_id')
        project = Project.objects.get(id=project_id, user=request.user) if project_id else None
        meeting = Meeting.objects.create(
            user=request.user,
            project=project,
            title=data.get('title'),
            datetime=data.get('datetime'),
            notes=data.get('notes', '')
        )
        return JsonResponse({'status': 'success', 'id': meeting.id})
    except Exception as e:
        return JsonResponse({'error': str(e)}, status=400)

@login_required(login_url=LOGIN_URL)
@require_POST
def update_meeting(request, pk):
    try:
        data = json.loads(request.body)
        meeting = Meeting.objects.get(pk=pk, user=request.user)
        if data.get('project_id'):
            meeting.project = Project.objects.get(id=data.get('project_id'), user=request.user)
        meeting.title = data.get('title', meeting.title)
        if data.get('datetime'):
            meeting.datetime = data.get('datetime', meeting.datetime)
        if 'notes' in data:
            meeting.notes = data.get('notes')
        meeting.save()
        return JsonResponse({'status': 'success'})
    except Exception as e:
        return JsonResponse({'error': str(e)}, status=400)

@login_required(login_url=LOGIN_URL)
@require_POST
def update_meeting_notes(request, pk):
    try:
        data = json.loads(request.body)
        meeting = Meeting.objects.get(pk=pk, user=request.user)
        meeting.notes = data.get('notes', '')
        meeting.save()
        return JsonResponse({'status': 'success'})
    except Exception as e:
        return JsonResponse({'error': str(e)}, status=400)

@login_required(login_url=LOGIN_URL)
@require_POST
def delete_meeting(request, pk):
    Meeting.objects.get(pk=pk, user=request.user).delete()
    return JsonResponse({'status': 'success'})

@login_required(login_url=LOGIN_URL)
def project_details(request, pk):
    try:
        project = Project.objects.get(pk=pk, user=request.user)
    except Project.DoesNotExist:
        return JsonResponse({'error': 'Project not found'}, status=404)
    
    # Calculate hours worked on this project
    sessions = AttendanceSession.objects.filter(project=project, user=request.user).order_by('-check_in_time')
    total_seconds = 0
    now_utc = timezone.now()
    logs_data = []
    for s in sessions:
        end = s.check_out_time if s.check_out_time else now_utc
        dur = 0
        if end > s.check_in_time:
            dur = (end - s.check_in_time).total_seconds()
            total_seconds += dur
        
        check_in_local = timezone.localtime(s.check_in_time)
        check_out_local = timezone.localtime(s.check_out_time) if s.check_out_time else None
        logs_data.append({
            'date': s.date.isoformat(),
            'check_in': check_in_local.strftime("%I:%M %p"),
            'check_out': check_out_local.strftime("%I:%M %p") if check_out_local else 'Active',
            'duration': round(dur / 3600, 2),
            'notes': s.task.title if s.task else (s.notes if s.notes else '')
        })
            
    # Task stats & data
    tasks = project.tasks.filter(user=request.user).order_by('-created_at')
    tasks_data = [{
        'id': t.id,
        'title': t.title,
        'description': t.description,
        'status': t.status,
        'priority': t.priority,
        'link': t.link,
        'created_at': timezone.localtime(t.created_at).strftime("%Y-%m-%d %I:%M %p"),
        'completed_at': timezone.localtime(t.completed_at).strftime("%Y-%m-%d %I:%M %p") if t.completed_at else None
    } for t in tasks]

    # Meetings
    meetings = project.meetings.all().order_by('-datetime')
    meetings_data = [{
        'id': m.id,
        'title': m.title,
        'datetime': m.datetime.isoformat(),
        'notes': m.notes
    } for m in meetings]

    # Files
    files = project.files.all().order_by('-created_at')
    files_data = [{
        'id': f.id,
        'name': f.name,
        'url': f.file.url if f.file else None,
        'type': f.file_type,
        'extension': f.extension,
        'size': f.size,
        'created_at': timezone.localtime(f.created_at).strftime("%Y-%m-%d %I:%M %p")
    } for f in files]

    res = {
        'id': project.id,
        'name': project.name,
        'description': project.description,
        'bug_sheet_url': project.bug_sheet_url,
        'start_date': project.start_date.isoformat() if project.start_date else None,
        'end_date': project.end_date.isoformat() if project.end_date else None,
        'worked_hours': round(total_seconds / 3600, 2),
        'pending_tasks': sum(1 for t in tasks_data if t['status'] == 'Pending'),
        'completed_tasks': sum(1 for t in tasks_data if t['status'] == 'Completed'),
        'logs': logs_data,
        'tasks': tasks_data,
        'meetings': meetings_data,
        'files': files_data
    }
    return JsonResponse(res, safe=False)

@login_required(login_url=LOGIN_URL)
def project_notes(request, project_id):
    if request.method == 'POST':
        data = json.loads(request.body)
        project = Project.objects.get(id=project_id, user=request.user)
        n = ProjectNote.objects.create(
            project=project,
            title=data.get('title'),
            content=data.get('content')
        )
        return JsonResponse({'status': 'success', 'id': n.id})
    else:
        notes = ProjectNote.objects.filter(project_id=project_id, project__user=request.user).order_by('-created_at')
        return JsonResponse([{
            'id': n.id,
            'title': n.title,
            'content': n.content,
            'created_at': n.created_at.isoformat()
        } for n in notes], safe=False)

@login_required(login_url=LOGIN_URL)
@require_POST
def delete_project_note(request, pk):
    ProjectNote.objects.get(pk=pk, project__user=request.user).delete()
    return JsonResponse({'status': 'success'})

@login_required(login_url=LOGIN_URL)
@require_POST
def upload_project_file(request, project_id):
    try:
        project = Project.objects.get(id=project_id, user=request.user)
        files = request.FILES.getlist('files') or request.FILES.getlist('file')
        
        custom_name = request.POST.get('name')
        uploaded_files = []
        for f in files:
            ext = os.path.splitext(f.name)[1].lower()
            pf = ProjectFile.objects.create(
                project=project,
                user=request.user,
                name=custom_name or f.name,
                file=f,
                extension=ext,
                size=f.size,
                file_type=f.content_type
            )
            uploaded_files.append({'id': pf.id, 'name': pf.name})
            
        return JsonResponse({'status': 'success', 'files': uploaded_files})
    except Exception as e:
        return JsonResponse({'error': str(e)}, status=400)

@login_required(login_url=LOGIN_URL)
@require_POST
def update_project_file(request, pk):
    try:
        pf = ProjectFile.objects.get(pk=pk, user=request.user)
        data = json.loads(request.body)
        if 'name' in data:
            pf.name = data['name'].strip()
            pf.save()
        return JsonResponse({'status': 'success', 'name': pf.name})
    except Exception as e:
        return JsonResponse({'error': str(e)}, status=400)

@login_required(login_url=LOGIN_URL)
@require_POST
def delete_project_file(request, pk):
    try:
        pf = ProjectFile.objects.get(pk=pk, user=request.user)
        # Delete physical file
        if pf.file:
            if os.path.isfile(pf.file.path):
                os.remove(pf.file.path)
        pf.delete()
        return JsonResponse({'status': 'success'})
    except Exception as e:
        return JsonResponse({'error': str(e)}, status=400)

@login_required(login_url=LOGIN_URL)
def reminder_list(request):
    project_id = request.GET.get('project_id')
    reminders = Reminder.objects.filter(user=request.user)
    if project_id:
        reminders = reminders.filter(project_id=project_id)
    reminders = reminders.order_by('datetime')
    data = []
    for r in reminders:
        data.append({
            'id': r.id,
            'title': r.title,
            'description': r.description,
            'datetime': r.datetime.isoformat(),
            'project_id': r.project_id if r.project else None,
            'project_name': r.project.name if r.project else None,
            'is_completed': r.is_completed
        })
    return JsonResponse(data, safe=False)

@login_required(login_url=LOGIN_URL)
@require_POST
def add_reminder(request):
    try:
        data = json.loads(request.body)
        project = None
        if data.get('project_id'):
            project = Project.objects.get(id=data.get('project_id'), user=request.user)
            
        reminder = Reminder.objects.create(
            user=request.user,
            project=project,
            title=data.get('title'),
            description=data.get('description', ''),
            datetime=data.get('datetime')
        )
        return JsonResponse({'status': 'success', 'id': reminder.id})
    except Exception as e:
        return JsonResponse({'error': str(e)}, status=400)

@login_required(login_url=LOGIN_URL)
@require_POST
def update_reminder(request, pk):
    try:
        data = json.loads(request.body)
        reminder = Reminder.objects.get(pk=pk, user=request.user)
        
        if 'project_id' in data:
            if data['project_id']:
                reminder.project = Project.objects.get(id=data['project_id'], user=request.user)
            else:
                reminder.project = None
                
        reminder.title = data.get('title', reminder.title)
        reminder.description = data.get('description', reminder.description)
        if data.get('datetime'):
            reminder.datetime = data.get('datetime')
            
        reminder.save()
        return JsonResponse({'status': 'success'})
    except Exception as e:
        return JsonResponse({'error': str(e)}, status=400)

@login_required(login_url=LOGIN_URL)
@require_POST
def delete_reminder(request, pk):
    try:
        Reminder.objects.get(pk=pk, user=request.user).delete()
        return JsonResponse({'status': 'success'})
    except Exception as e:
        return JsonResponse({'error': str(e)}, status=400)

@login_required(login_url=LOGIN_URL)
@require_POST
def toggle_reminder(request, pk):
    try:
        reminder = Reminder.objects.get(pk=pk, user=request.user)
        reminder.is_completed = not reminder.is_completed
        reminder.save()
        return JsonResponse({'status': 'success', 'is_completed': reminder.is_completed})
    except Exception as e:
        return JsonResponse({'error': str(e)}, status=400)

@login_required(login_url=LOGIN_URL)
def calendar_data(request):
    try:
        from datetime import datetime, timedelta, date
        start_date = request.GET.get('start')
        end_date = request.GET.get('end')
        employee_id = request.GET.get('employee_id')  # For filtering by specific employee
        
        # Convert string dates to date objects
        start_date_obj = None
        end_date_obj = None
        if start_date:
            try:
                start_date_obj = datetime.strptime(start_date, '%Y-%m-%d').date()
            except ValueError:
                pass
        if end_date:
            try:
                end_date_obj = datetime.strptime(end_date, '%Y-%m-%d').date()
            except ValueError:
                pass
        
        # Default to current user
        target_user = request.user
        
        # Admin can view all employees' data
        if employee_id and employee_id != 'all':
            try:
                employee = Employee.objects.get(id=employee_id)
                target_user = employee.user
            except Employee.DoesNotExist:
                target_user = request.user
        elif employee_id == 'all':
            # If admin wants all employees (flag to include all employees' leaves)
            # Will be handled below with leave requests
            target_user = None
        
        meetings = Meeting.objects.filter(user=target_user) if target_user else Meeting.objects.none()
        reminders = Reminder.objects.filter(user=target_user) if target_user else Reminder.objects.none()
        attendance = AttendanceSession.objects.filter(user=target_user) if target_user else AttendanceSession.objects.none()
        
        # Leave requests - show user's own leaves or all approved/pending leaves if admin viewing all
        if target_user:
            leaves = LeaveRequest.objects.filter(user=target_user)
        else:
            # Show all approved leaves for admin view
            leaves = LeaveRequest.objects.filter(status='Approved')
        
        if start_date_obj and end_date_obj:
            meetings = meetings.filter(datetime__date__gte=start_date_obj, datetime__date__lte=end_date_obj)
            reminders = reminders.filter(datetime__date__gte=start_date_obj, datetime__date__lte=end_date_obj)
            attendance = attendance.filter(check_in_time__date__gte=start_date_obj, check_in_time__date__lte=end_date_obj)
            leaves = leaves.filter(date__gte=start_date_obj, date__lte=end_date_obj)
            
        events = []
        now_local = timezone.localtime(timezone.now())
        
        for m in meetings:
            local_dt = timezone.localtime(m.datetime)
            events.append({
                'id': f'meeting_{m.id}',
                'type': 'meeting',
                'title': m.title,
                'start': local_dt.isoformat(),
                'end': (local_dt + timedelta(hours=1)).isoformat(),
                'project': m.project.name if m.project else 'General',
                'color': 'rgba(99, 102, 241, 0.9)',
                'icon': 'users'
            })
            
        for r in reminders:
            local_dt = timezone.localtime(r.datetime)
            events.append({
                'id': f'reminder_{r.id}',
                'type': 'reminder',
                'title': r.title,
                'start': local_dt.isoformat(),
                'end': (local_dt + timedelta(minutes=30)).isoformat(),
                'project': r.project.name if r.project else 'General',
                'color': 'rgba(245, 158, 11, 0.9)',
                'icon': 'bell'
            })
            
        for a in attendance:
            start = timezone.localtime(a.check_in_time)
            end = timezone.localtime(a.check_out_time) if a.check_out_time else now_local
            events.append({
                'id': f'attendance_{a.id}',
                'type': 'attendance',
                'title': f'🕒 Work: {a.project.name if a.project else "General"}',
                'start': start.isoformat(),
                'end': end.isoformat(),
                'project': a.project.name if a.project else 'General',
                'color': 'rgba(16, 185, 129, 0.9)',
                'icon': 'clock'
            })
        
        # Add leave requests to calendar
        for leave in leaves:
            employee_name = leave.user.get_full_name() or leave.user.username
            leave_type_text = 'Leave'
            if leave.status == 'Pending':
                leave_type_text = f'{employee_name} - Pending Leave'
            elif leave.status == 'Approved':
                leave_type_text = f'{employee_name} - Leave'
            else:
                leave_type_text = f'{employee_name} - {leave.status} Leave'
            
            # Determine color based on status
            if leave.status == 'Approved':
                color = 'rgba(239, 68, 68, 0.9)'  # Red for approved leaves
                icon = 'calendar-x'
            elif leave.status == 'Pending':
                color = 'rgba(168, 85, 247, 0.9)'  # Purple for pending
                icon = 'help-circle'
            elif leave.status == 'Rejected':
                color = 'rgba(107, 114, 128, 0.9)'  # Gray for rejected
                icon = 'x-circle'
            else:
                color = 'rgba(59, 130, 246, 0.9)'  # Blue for cancelled
                icon = 'alert-circle'
            
            leave_date = leave.date
            # For all-day events, use date string directly to avoid timezone shifting
            date_str = leave_date.isoformat()
            
            events.append({
                'id': f'leave_{leave.id}',
                'type': 'leave',
                'title': leave_type_text,
                'start': date_str,
                'end': date_str,
                'project': leave.reason or 'Leave Request',
                'color': color,
                'icon': icon,
                'status': leave.status,
                'employee_id': leave.user.id
            })
            
        return JsonResponse(events, safe=False)
    except Exception as e:
        return JsonResponse({'error': str(e)}, status=400)

from django.http import JsonResponse
import json


from django.contrib.auth.decorators import login_required
from django.views.decorators.http import require_http_methods
from django.http import JsonResponse
import json

from .models import Employee



@login_required

def employee_profile(request):
    employee, created = Employee.objects.get_or_create(
        user=request.user,
        defaults={
            'name': request.user.username,
            'email': request.user.email,
            'role': 'Employee'
        }
    )

    return JsonResponse({
        'name': employee.name,
        'email': employee.email,
        'phone': employee.phone or '',
        'date_of_birth': employee.date_of_birth.strftime('%Y-%m-%d') if employee.date_of_birth else '',
        'address': employee.address or '',
        'role': employee.role or 'Employee',
        'bank_name': employee.bank_name or '',
        'branch': employee.branch or '',
        'bank_acc_no': employee.bank_acc_no or '',
        'ifsc_code': employee.ifsc_code or '',
    })


@login_required

@login_required
@require_http_methods(["POST"])
def employee_update(request):
    try:
        data = json.loads(request.body)
    except json.JSONDecodeError:
        return JsonResponse({'status': 'error', 'message': 'Invalid JSON'}, status=400)

    # Get or create the employee profile
    emp, _ = Employee.objects.get_or_create(user=request.user)

    # Update all fields dynamically
    fields = ['name', 'email', 'phone', 'address', 'bank_name', 
              'branch', 'bank_acc_no', 'ifsc_code']
    
    for field in fields:
        setattr(emp, field, data.get(field, '').strip())

    # Handle Date separately
    dob = data.get('date_of_birth', '').strip()
    emp.date_of_birth = dob if dob else None
    
    emp.save()
    return JsonResponse({'status': 'success'})
import logging
from django.views.decorators.csrf import csrf_protect
from django.contrib.auth.decorators import login_required

logger = logging.getLogger(__name__)

from django.contrib.auth.models import User
from django.contrib.auth.decorators import login_required, user_passes_test
from django.http import JsonResponse
import json
from django.core.exceptions import PermissionDenied

def is_admin(user):
    # This checks if the user is logged in AND is a staff member
    if user.is_authenticated and user.is_staff:
        return True
    # Raising PermissionDenied triggers a 403 Forbidden
    raise PermissionDenied


@login_required
@user_passes_test(lambda u: u.is_staff, login_url='/login/')
@require_http_methods(["POST"])
def employee_add(request):
    try:
        data = json.loads(request.body)
        email = data.get('email')
        
        # 1. Logic to identify the employee
        if email:
            # Try to get existing user or create a new one
            user, created = User.objects.get_or_create(
                username=email,
                defaults={'email': email}
            )
            if created:
                user.set_password('12345678')
                user.save(update_fields=['password'])
            # Ensure an Employee profile exists for this user
            employee, emp_created = Employee.objects.get_or_create(user=user)
            # Sync email if it was missing
            if not employee.email:
                employee.email = email
        else:
            # Fallback for current logged-in user
            employee = Employee.objects.filter(user=request.user).first()
            if not employee:
                employee = Employee.objects.create(user=request.user)

        # 2. Update fields (Check key names!)
        employee.name = data.get('name', employee.name)
        employee.role = data.get('role', employee.role)
        employee.phone = data.get('phone', employee.phone)
        employee.date_of_birth = data.get('dob') or employee.date_of_birth
        employee.address = data.get('address', employee.address)
        employee.bank_name = data.get('bank_name', employee.bank_name)
        
        # NOTE: Check if your key is 'bank_acc_no' or 'account_no'
        # Your JS sends 'bank_acc_no', but your view reads 'account_no'
        employee.bank_acc_no = data.get('bank_acc_no', employee.bank_acc_no) 
        
        employee.ifsc_code = data.get('ifsc_code', employee.ifsc_code)
        employee.save()
        
        return JsonResponse({'status': 'success'})
    except Exception as e:
        return JsonResponse({'status': 'error', 'message': str(e)}, status=400)
    
@login_required
@login_required(login_url=LOGIN_URL)
def api_employee_list(request):
    employees = Employee.objects.all().values(
        'id',
        'user_id',
        'name',
        'email',
        'role',
        'phone'
    )
    return JsonResponse({'employees': list(employees)})

import json
from django.shortcuts import get_object_or_404
from django.http import JsonResponse
from django.contrib.auth.decorators import login_required, user_passes_test

@login_required
@user_passes_test(lambda u: u.is_staff)
def api_employee_detail(request, employee_id):
    employee = get_object_or_404(Employee, id=employee_id)

    if request.method == 'PUT':
        try:
            data = json.loads(request.body)
            # Update fields
            employee.name = data.get('name', employee.name)
            employee.email = data.get('email', employee.email)
            employee.role = data.get('role', employee.role)
            employee.address = data.get('address', employee.address)
            employee.phone = data.get('phone', employee.phone)
            # Ensure date format is valid
            dob = data.get('dob')
            if dob:
                employee.date_of_birth = dob
            employee.bank_name = data.get('bank_name', employee.bank_name)
            employee.bank_acc_no = data.get('bank_acc_no', employee.bank_acc_no)
            employee.ifsc_code = data.get('ifsc_code', employee.ifsc_code)
            
            employee.save()
            return JsonResponse({'status': 'success'})
        except Exception as e:
            return JsonResponse({'status': 'error', 'message': str(e)}, status=400)

    # GET request
    data = {
        'id': employee.id,
        'name': employee.name,
        'email': employee.email,
        'role': employee.role,
        'phone': employee.phone,
        'address': employee.address,
        'dob': employee.date_of_birth.strftime('%Y-%m-%d') if employee.date_of_birth else '',
        'bank_name': employee.bank_name,
        'bank_acc_no': employee.bank_acc_no,
        'ifsc_code': employee.ifsc_code,
    }
    return JsonResponse(data)


@login_required(login_url=LOGIN_URL)
def projects_page(request):
    return render(request, 'crm/projects.html')


@login_required(login_url=LOGIN_URL)
def tasks_page(request):
    return render(request, 'crm/tasks.html')


@login_required(login_url=LOGIN_URL)
def meetings_page(request):
    return render(request, 'crm/meetings.html')


@login_required(login_url=LOGIN_URL)
def reminders_page(request):
    return render(request, 'crm/reminders.html')


@login_required(login_url=LOGIN_URL)
def leaves_page(request):
    return render(request, 'crm/leaves.html')


@login_required(login_url=LOGIN_URL)
def calendar_page(request):
    return render(request, 'crm/calendar.html')


@login_required(login_url=LOGIN_URL)
def timeline_page(request):
    return render(request, 'crm/timeline.html')


@login_required(login_url=LOGIN_URL)
def employee_page(request):
    return render(request, 'crm/employee.html')


@login_required(login_url=LOGIN_URL)
@user_passes_test(lambda u: u.is_staff, login_url='/crm/login/')
def employee_list_page(request):
    employees = Employee.objects.all()
    return render(request, 'crm/employees_list.html', {'employees': employees})


@login_required(login_url=LOGIN_URL)
def project_detail_page(request, pk):
    return render(request, 'crm/project_details.html', {'project_id': pk})

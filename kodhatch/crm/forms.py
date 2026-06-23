from django import forms
from django.core.exceptions import ValidationError
from django.utils.translation import gettext_lazy as _
from django.utils import timezone
import re
from datetime import date
from .models import Employee, Task


class EmployeeForm(forms.ModelForm):
    """Form for Employee profile with comprehensive validation"""
    
    name = forms.CharField(
        max_length=100,
        min_length=2,
        required=True,
        strip=True,
        widget=forms.TextInput(attrs={
            'class': 'form-control',
            'placeholder': 'Enter full name',
        }),
        error_messages={
            'required': _('Full name is required'),
            'max_length': _('Name cannot exceed 100 characters'),
            'min_length': _('Name must be at least 2 characters long'),
        }
    )
    
    email = forms.EmailField(
        max_length=254,
        required=True,
        widget=forms.EmailInput(attrs={
            'class': 'form-control',
            'placeholder': 'Enter email address',
        }),
        error_messages={
            'required': _('Email is required'),
            'invalid': _('Enter a valid email address'),
            'max_length': _('Email cannot exceed 254 characters'),
        }
    )
    
    phone = forms.CharField(
        max_length=15,
        min_length=10,
        required=True,
        strip=True,
        widget=forms.TextInput(attrs={
            'class': 'form-control',
            'placeholder': 'Enter phone number',
            'type': 'tel',
        }),
        error_messages={
            'required': _('Phone number is required'),
            'max_length': _('Phone number cannot exceed 15 characters'),
            'min_length': _('Phone number must be at least 10 characters'),
        }
    )
    
    date_of_birth = forms.DateField(
        required=False,
        widget=forms.DateInput(attrs={
            'class': 'form-control',
            'type': 'date',
        }),
        error_messages={
            'invalid': _('Enter a valid date'),
        }
    )
    
    address = forms.CharField(
        max_length=500,
        min_length=5,
        required=False,
        strip=True,
        widget=forms.Textarea(attrs={
            'class': 'form-control',
            'rows': '2',
            'placeholder': 'Enter your address',
        }),
        error_messages={
            'max_length': _('Address cannot exceed 500 characters'),
            'min_length': _('Address must be at least 5 characters long'),
        }
    )
    
    bank_name = forms.CharField(
        max_length=100,
        min_length=2,
        required=False,
        strip=True,
        widget=forms.TextInput(attrs={
            'class': 'form-control',
            'placeholder': 'Enter bank name',
        }),
        error_messages={
            'max_length': _('Bank name cannot exceed 100 characters'),
            'min_length': _('Bank name must be at least 2 characters long'),
        }
    )
    
    branch = forms.CharField(
        max_length=100,
        min_length=2,
        required=False,
        strip=True,
        widget=forms.TextInput(attrs={
            'class': 'form-control',
            'placeholder': 'Enter branch name',
        }),
        error_messages={
            'max_length': _('Branch cannot exceed 100 characters'),
            'min_length': _('Branch must be at least 2 characters long'),
        }
    )
    
    bank_acc_no = forms.CharField(
        max_length=20,
        min_length=9,
        required=False,
        strip=True,
        widget=forms.TextInput(attrs={
            'class': 'form-control',
            'placeholder': 'Enter account number',
            'autocomplete': 'off',
        }),
        error_messages={
            'max_length': _('Account number cannot exceed 20 characters'),
            'min_length': _('Account number must be at least 9 characters'),
        }
    )
    
    ifsc_code = forms.CharField(
        max_length=11,
        min_length=11,
        required=False,
        strip=True,
        widget=forms.TextInput(attrs={
            'class': 'form-control',
            'placeholder': 'Enter IFSC code',
        }),
        error_messages={
            'max_length': _('IFSC code must be exactly 11 characters'),
            'min_length': _('IFSC code must be exactly 11 characters'),
        }
    )
    
    class Meta:
        model = Employee
        fields = ['name', 'email', 'phone', 'date_of_birth', 'address', 
                  'bank_name', 'branch', 'bank_acc_no', 'ifsc_code']
    
    def clean_name(self):
        """Validate name - only letters, spaces, and hyphens"""
        name = self.cleaned_data.get('name', '')
        if name and not re.match(r"^[a-zA-Z\s\-'.]+$", name):
            raise ValidationError(
                _('Name can only contain letters, spaces, hyphens, and apostrophes'),
                code='invalid_name_chars'
            )
        return name
    
    def clean_phone(self):
        """Validate phone number format"""
        phone = self.cleaned_data.get('phone', '')
        if phone:
            # Remove spaces and formatting for digit count check
            digits_only = re.sub(r'[^\d]', '', phone)
            if len(digits_only) < 10:
                raise ValidationError(
                    _('Phone number must contain at least 10 digits'),
                    code='invalid_phone_length'
                )
            if not re.match(r'^[0-9\s\-\+\(\)]+$', phone):
                raise ValidationError(
                    _('Phone number can only contain digits, spaces, hyphens, plus, parentheses'),
                    code='invalid_phone_chars'
                )
        return phone
    
    def clean_date_of_birth(self):
        """Validate date of birth"""
        dob = self.cleaned_data.get('date_of_birth')
        if dob:
            if dob > date.today():
                raise ValidationError(
                    _('Date of birth cannot be in the future'),
                    code='invalid_dob_future'
                )
            age = (date.today() - dob).days // 365
            if age < 18:
                raise ValidationError(
                    _('Employee must be at least 18 years old'),
                    code='invalid_dob_age'
                )
        return dob
    
    def clean_address(self):
        """Validate address"""
        address = self.cleaned_data.get('address', '')
        if address and len(address) < 5:
            raise ValidationError(
                _('Address must be at least 5 characters long'),
                code='invalid_address_length'
            )
        return address
    
    def clean_bank_name(self):
        """Validate bank name"""
        bank_name = self.cleaned_data.get('bank_name', '')
        if bank_name and not re.match(r"^[a-zA-Z\s\-\.&]+$", bank_name):
            raise ValidationError(
                _('Bank name can only contain letters, spaces, hyphens, periods, and ampersands'),
                code='invalid_bank_name_chars'
            )
        return bank_name
    
    def clean_branch(self):
        """Validate branch name"""
        branch = self.cleaned_data.get('branch', '')
        if branch and not re.match(r"^[a-zA-Z0-9\s\-\.&]+$", branch):
            raise ValidationError(
                _('Branch can only contain letters, numbers, spaces, hyphens, periods, and ampersands'),
                code='invalid_branch_chars'
            )
        return branch
    
    def clean_ifsc_code(self):
        """Validate IFSC code format - exactly 11 chars: 4 letters, 0, 6 alphanumeric"""
        ifsc_code = self.cleaned_data.get('ifsc_code', '')
        if ifsc_code:
            if len(ifsc_code) != 11:
                raise ValidationError(
                    _('IFSC code must be exactly 11 characters'),
                    code='invalid_ifsc_length'
                )
            if not re.match(r'^[A-Z]{4}0[A-Z0-9]{6}$', ifsc_code):
                raise ValidationError(
                    _('IFSC code format is invalid. Format should be: 4 letters, then 0, then 6 alphanumeric (e.g., ABCD0123456)'),
                    code='invalid_ifsc_format'
                )
        return ifsc_code
    
    def clean_bank_acc_no(self):
        """Validate bank account number - digits only"""
        bank_acc_no = self.cleaned_data.get('bank_acc_no', '')
        if bank_acc_no:
            if not re.match(r'^[0-9]{9,20}$', bank_acc_no):
                raise ValidationError(
                    _('Bank account number must be 9-20 digits with no special characters'),
                    code='invalid_bank_acc_format'
                )
        return bank_acc_no
    
    def clean(self):
        """Cross-field validation"""
        cleaned_data = super().clean()
        bank_name = cleaned_data.get('bank_name', '')
        bank_acc_no = cleaned_data.get('bank_acc_no', '')
        branch = cleaned_data.get('branch', '')
        ifsc_code = cleaned_data.get('ifsc_code', '')
        
        # If any bank detail is provided, all should be provided
        bank_details = [bank_name, bank_acc_no, branch, ifsc_code]
        bank_details_count = sum(1 for detail in bank_details if detail)
        
        if bank_details_count > 0 and bank_details_count < 4:
            raise ValidationError(
                _('Please provide all bank details (Bank Name, Branch, Account Number, and IFSC Code) or leave them blank'),
                code='incomplete_bank_details'
            )
        
        return cleaned_data


class TaskForm(forms.ModelForm):
    """Form for Task with comprehensive validation for completion status"""
    
    title = forms.CharField(
        max_length=255,
        min_length=3,
        required=True,
        strip=True,
        widget=forms.TextInput(attrs={
            'class': 'form-control',
            'placeholder': 'Enter task title',
        }),
        error_messages={
            'required': _('Task title is required'),
            'max_length': _('Task title cannot exceed 255 characters'),
            'min_length': _('Task title must be at least 3 characters long'),
        }
    )
    
    description = forms.CharField(
        required=False,
        strip=True,
        widget=forms.Textarea(attrs={
            'class': 'form-control',
            'rows': '4',
            'placeholder': 'Enter task description (optional)',
        }),
        error_messages={
            'max_length': _('Description cannot exceed 1000 characters'),
        }
    )
    
    status = forms.ChoiceField(
        choices=[
            ('Pending', 'Pending'),
            ('Completed', 'Completed'),
        ],
        required=True,
        widget=forms.Select(attrs={
            'class': 'form-control',
        }),
        error_messages={
            'required': _('Task status is required'),
            'invalid_choice': _('Invalid status choice'),
        }
    )
    
    priority = forms.ChoiceField(
        choices=[
            ('Low', 'Low'),
            ('Medium', 'Medium'),
            ('High', 'High'),
        ],
        required=True,
        initial='Medium',
        widget=forms.Select(attrs={
            'class': 'form-control',
        }),
        error_messages={
            'required': _('Priority is required'),
            'invalid_choice': _('Invalid priority choice'),
        }
    )
    
    link = forms.URLField(
        required=False,
        widget=forms.URLInput(attrs={
            'class': 'form-control',
            'placeholder': 'Enter task URL (optional)',
        }),
        error_messages={
            'invalid': _('Enter a valid URL'),
        }
    )
    
    class Meta:
        model = Task
        fields = ['title', 'description', 'status', 'priority', 'link']
    
    def clean_title(self):
        """Validate task title"""
        title = self.cleaned_data.get('title', '')
        if title:
            # Check if title contains only valid characters
            if not re.match(r"^[a-zA-Z0-9\s\-_().,']+$", title):
                raise ValidationError(
                    _('Task title can only contain letters, numbers, spaces, hyphens, underscores, and basic punctuation'),
                    code='invalid_title_chars'
                )
        return title
    
    def clean_description(self):
        """Validate task description"""
        description = self.cleaned_data.get('description', '')
        if description and len(description) > 1000:
            raise ValidationError(
                _('Description cannot exceed 1000 characters'),
                code='invalid_description_length'
            )
        return description
    
    def clean_status(self):
        """Validate task status"""
        status = self.cleaned_data.get('status', '')
        return status
    
    def clean(self):
        """
        Cross-field validation:
        - If status is Completed, ensure completed_at will be set or is already set
        """
        cleaned_data = super().clean()
        status = cleaned_data.get('status')
        
        # If marking as Completed
        if status == 'Completed':
            # Check if this is an update to an existing task
            if self.instance and self.instance.pk:
                # Validate that the task can be marked as completed
                if not self.instance.completed_at:
                    # completed_at will be set automatically in the view/model save
                    pass
            
        return cleaned_data
    
    def save(self, commit=True):
        """
        Save the form and set completed_at when status is Completed
        """
        task = super().save(commit=False)
        
        # If status is Completed and completed_at is not set, set it now
        if task.status == 'Completed' and not task.completed_at:
            task.completed_at = timezone.now()
        
        # If status is changed from Completed back to Pending, clear completed_at
        if task.status == 'Pending' and task.completed_at:
            task.completed_at = None
        
        if commit:
            task.save()
        
        return task

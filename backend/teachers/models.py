from django.db import models
from accounts.models import User


class Teacher(models.Model):
    teacher_id = models.OneToOneField(User, 
                                   on_delete=models.CASCADE, 
                                   related_name="teacher")
    class_id = models.ManyToManyField('classes.Class',
                                     related_name='teachers',
                                     blank=True)
    status = models.CharField(default='new')
    specialty= models.CharField() 
    
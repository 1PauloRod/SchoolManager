from rest_framework.response import Response 
from rest_framework.views import APIView
from accounts.permissions import isAdmin, isTeacher
from .serializers import TeacherSerializer
from rest_framework import status
from .models import Teacher
from .services import getTeacher, deleteTeacher
from .pagination import DefaultPagination
from django.db.models import Q
from rest_framework.permissions import IsAuthenticated

class TeachersView(APIView):
    
    def get_permissions(self):
        
        if self.request.method == 'GET':
            return [isTeacher()]
        return [isAdmin]
    
    def get(self, request):
        
        teachers = Teacher.objects.all().order_by("id")
        
        search = request.query_params.get('search')
        
        if search:
            teachers = teachers.filter(
                Q(teacher_id__name__icontains=search) |
                Q(teacher_id__email__icontains=search)
            )
        
        paginator = DefaultPagination()
        
        page = paginator.paginate_queryset(teachers, request)
        
        serializer = TeacherSerializer(page, many=True)
        
        return paginator.get_paginated_response(serializer.data)
        
    def post(self, request):
        
        serializer = TeacherSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        
        return Response(serializer.data, 
                        status=status.HTTP_201_CREATED)
        

class TeacherView(APIView):
    
    def get_permissions(self):
            
            if self.request.method == 'GET':
                return [isTeacher()]
            return [isAdmin]
    
    def get(self, request, teacher_id):
        
        teacher = getTeacher(teacher_id)
        
        serializer = TeacherSerializer(teacher)
        
        return Response(serializer.data, 
                        status=status.HTTP_200_OK)
        
    
    def delete(self, request, teacher_id):
        
        teacher = deleteTeacher(teacher_id)
        
        return Response(
            {"message": f"Professor {teacher.teacher_id.name} deletado com sucesso."},
            status=status.HTTP_200_OK 
            
        )
    
    def patch(self, request, teacher_id):
        
        teacher = getTeacher(teacher_id)
        
        serializer = TeacherSerializer(teacher, request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        
        return Response(
            {"message:" f"Professor {teacher.teacher_id.name} atualizado com sucesso."}, 
            status=status.HTTP_200_OK
        )
    
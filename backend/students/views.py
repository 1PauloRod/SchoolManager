from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework import status
from accounts.permissions import isAdmin
from .serializers import StudentSerializer
from .models import Student
from .services import getStudent, deleteStudent
from .pagination import DefaultPagination
from django.db.models import Q

class StudentsView(APIView):
    
    permission_classes = [isAdmin]
    
    def get(self, request):
       
       students = Student.objects.all().order_by("id")
       
       search = request.query_params.get('search')
       
       if search:
           students = students.filter(
               Q(student_id__name__icontains=search) |
               Q(student_id__email__icontains=search)  
           )
       
       paginator = DefaultPagination()
       
       page = paginator.paginate_queryset(students, request)
       
       serializer = StudentSerializer(page, many=True)
       
       return paginator.get_paginated_response(serializer.data)
   
    def post(self, request):
       
        serializer = StudentSerializer(data=request.data)
        serializer.is_valid(raise_exception=True) 
        serializer.save()
       
        return Response(serializer.data, 
                        status=status.HTTP_201_CREATED)
   
   
class StudentView(APIView):
    
    permission_classes = [isAdmin]
    
    def get(self, request, student_id):
        
        student = getStudent(student_id)
        
        serializer = StudentSerializer(student)
        
        return Response(serializer.data, 
                        status=status.HTTP_200_OK)
    
    def delete(self, request, student_id):
        
        student = deleteStudent(student_id)
        
        return Response({"message": f"Estudante {student.student_id.name} deletado com sucesso."}, 
                        status=status.HTTP_200_OK)
    
    def patch(self, request, student_id):
        
        student = getStudent(student_id)
        
        serializer = StudentSerializer(instance=student, 
                                       data=request.data,
                                       partial=True)
        serializer.is_valid(raise_exception=True) 
        serializer.save() 
        
        return Response({"message": f"Estudante {student.student_id.name} atualizado com sucesso."}, 
                        status=status.HTTP_200_OK)
        
        
    
    


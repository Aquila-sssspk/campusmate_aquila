from django.contrib import admin

from .models import FAQ, PrivateNotice

admin.site.register(PrivateNotice)
admin.site.register(FAQ)

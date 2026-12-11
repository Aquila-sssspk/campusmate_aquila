from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [("accounts", "0001_initial")]

    operations = [
        migrations.AddField(
            model_name="user",
            name="microsoft_tenant_id",
            field=models.UUIDField(blank=True, editable=False, null=True),
        ),
        migrations.AddField(
            model_name="user",
            name="microsoft_object_id",
            field=models.UUIDField(blank=True, editable=False, null=True, unique=True),
        ),
    ]

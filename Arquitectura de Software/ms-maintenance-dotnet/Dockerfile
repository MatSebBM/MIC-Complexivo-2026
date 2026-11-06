# ==========================================
# Runtime ASP.NET Core 8 Alpine ultraligero
# ==========================================
FROM mcr.microsoft.com/dotnet/aspnet:8.0-alpine

WORKDIR /app

ENV ASPNETCORE_URLS=http://+:5000
ENV ASPNETCORE_ENVIRONMENT=Production

RUN addgroup -S appgroup && adduser -S appuser -G appgroup

COPY bin/publish/ .

RUN chown -R appuser:appgroup /app
USER appuser

EXPOSE 5000

HEALTHCHECK --interval=10s --timeout=5s --retries=5 \
  CMD wget --no-verbose --tries=1 --spider http://localhost:5000/ || exit 1

ENTRYPOINT ["dotnet", "MaintenanceService.dll"]

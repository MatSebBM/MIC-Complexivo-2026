# ==========================================
# Runtime JRE 21 Alpine ultraligero
# ==========================================
FROM eclipse-temurin:21-jre-alpine

WORKDIR /app

COPY target/ms-finances-springboot-1.0.0.jar app.jar

EXPOSE 8082

HEALTHCHECK --interval=10s --timeout=5s --retries=5 \
  CMD wget --no-verbose --tries=1 --spider http://localhost:8082/api/v1/finances/summary || exit 1

ENTRYPOINT ["java", "-XX:+UseContainerSupport", "-XX:MaxRAMPercentage=75.0", "-jar", "app.jar"]

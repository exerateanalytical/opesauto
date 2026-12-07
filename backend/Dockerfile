# Production Dockerfile for Transport ERP (Java 21 + Spring Boot)
FROM eclipse-temurin:21-jdk-jammy AS build
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends maven && rm -rf /var/lib/apt/lists/*
COPY pom.xml .
COPY src ./src
RUN mv src/main/resources/db/migration/V__001__init_inventory_m03_m05.sql src/main/resources/db/migration/V12__init_inventory_m03_m05.sql
RUN --mount=type=cache,target=/root/.m2 mvn clean package -DskipTests

FROM eclipse-temurin:21-jre-jammy
WORKDIR /app
COPY --from=build /app/target/*.jar app.jar
EXPOSE 8080
ENTRYPOINT ["java", "-jar", "app.jar"]

FROM eclipse-temurin:21-jdk-jammy AS build
WORKDIR /edge
COPY pom.xml .
COPY src ./src
RUN apt-get update && apt-get install -y maven && mvn clean package -DskipTests

FROM eclipse-temurin:21-jre-jammy
WORKDIR /edge
COPY --from=build /edge/target/*.jar edge-validator.jar
EXPOSE 8081
ENTRYPOINT ["java", "-jar", "edge-validator.jar"]

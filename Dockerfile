FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /src

COPY SecurePay.Domain/SecurePay.Domain.csproj SecurePay.Domain/
COPY SecurePay.Infrastructure/SecurePay.Infrastructure.csproj SecurePay.Infrastructure/
COPY SecurePay.API/SecurePay.API.csproj SecurePay.API/
RUN dotnet restore SecurePay.API/SecurePay.API.csproj

COPY SecurePay.Domain/ SecurePay.Domain/
COPY SecurePay.Infrastructure/ SecurePay.Infrastructure/
COPY SecurePay.API/ SecurePay.API/
RUN dotnet publish SecurePay.API/SecurePay.API.csproj \
    --configuration Release \
    --output /app/publish \
    --no-restore \
    /p:UseAppHost=false

FROM mcr.microsoft.com/dotnet/aspnet:10.0 AS runtime
WORKDIR /app
COPY --from=build /app/publish/ ./

ENV ASPNETCORE_ENVIRONMENT=Production \
    ASPNETCORE_URLS=http://+:10000 \
    ASPNETCORE_HTTP_PORTS=10000

EXPOSE 10000
ENTRYPOINT ["dotnet", "SecurePay.API.dll"]

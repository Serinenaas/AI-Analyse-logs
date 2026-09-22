FROM python:3.11-alpine

# docker CLI is needed so collector.py can run:
#   docker exec crowdsec cscli decisions list -o json
RUN apk add --no-cache docker-cli

WORKDIR /app
COPY collector.py ./

CMD ["python", "collector.py"]

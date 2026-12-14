FROM node:24-alpine
WORKDIR /app
ENV HOST=0.0.0.0 PORT=8080 DB_PATH=/data/study.sqlite
RUN mkdir /data && chown node:node /data
COPY dist/ dist/
COPY server/index.cjs server/
COPY src/study.js src/
USER node
VOLUME ["/data"]
EXPOSE 8080
CMD ["node","server/index.cjs"]

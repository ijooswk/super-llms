# Super LLMs

상용 LLM과 오픈 웨이트 LLM의 성능, 비용, 지역별 사용 가능 여부, 최소 하드웨어를 비교하는 정적 페이지입니다.

데이터 수집일은 `data/models.csv`의 `checked` 열에 있습니다.

## 구성

| 경로 | 내용 |
| --- | --- |
| `index.html`, `assets/` | 정적 페이지. 빌드 과정 없음 |
| `data/models.csv` | 모델별 ECI 점수와 90% 신용구간, 토큰 가격, 라이선스, 지역별 상태, 출시일과 출처 |
| `data/hardware.csv` | 오픈 웨이트 모델의 최소 메모리와 구성, 출처 |
| `data/infra.csv` | 오픈 웨이트 모델의 지역별 권장 최소 구성, 제공 클라우드, 출처. 직접 갱신 |
| `data/infra_regions.csv` | 지역별 수출 규제 요약과 출처. 직접 갱신 |
| `data/benchmarks.csv` | ECI에 포함된 벤치마크, 실행 주체, 추정 난이도 |
| `data/tasks.csv` | 작업별 점수에 쓰는 벤치마크와 설명, 출처 |
| `data/task_scores.csv` | 작업별 모델 점수(%)와 표준오차. `scripts/update_task_scores.py`가 생성 |
| `data/vals_index.csv` | 모델별 Vals Index 점수(%)와 표준오차, 버전, 출처. 직접 갱신 |
| `data/harness_scores.csv` | 같은 모델에서 하네스별 점수(%)와 95% 신뢰구간, 순위, 해결한 작업당 비용. `scripts/update_harness_scores.py`가 생성 |
| `data/regions.csv` | 공급사 API의 홍콩·중국·한국·일본 지원 여부와 출처 |
| `scripts/update_task_scores.py` | Epoch AI 데이터로 `data/task_scores.csv`를 다시 생성. `models.csv`나 `tasks.csv`를 바꾼 뒤 실행 |
| `scripts/update_harness_scores.py` | Harness Leaderboard 최신 릴리스로 `data/harness_scores.csv`를 다시 생성. 추가되거나 빠진 하네스는 자동 반영. huggingface.co와 us.aws.cdn.hf.co 접속이 필요하며, 내려받은 `cells.csv` 경로를 인자로 줄 수도 있음 |
| `scripts/validate.py` | 데이터 검증. 갱신 후 커밋 전에 실행 |

## 로컬 실행

```bash
python3 -m http.server 8000
```

http://localhost:8000 에서 확인합니다.

## 데이터 기준

- `index`, `low`, `high`: Epoch Capabilities Index 점수와 90% 신용구간(credible interval)
- `difficulty`: Epoch AI가 추정한 벤치마크 난이도. ECI와 같은 척도. 빈 값은 Epoch AI 데이터에 난이도가 없는 항목
- `input_price`, `output_price`: 100만 토큰당 달러
- `released`, `release_url`: 해당 모델 버전이 앱, API, 가중치 중 하나로 처음 일반 공개된 날짜(YYYY-MM-DD)와 출처. 일부 대상의 제한 공개는 제외. 공급사 공식 자료를 우선하며, 가중치 공개일은 더 늦을 수 있음. Mistral 5는 공급사가 미리보기로 공개한 날짜
- 페이지와 CSV의 텍스트는 영어로 작성. `type`과 지역 상태의 허용 값은 `scripts/validate.py`에 정의
- 빈 값: 확인하지 못한 항목. 추정값을 넣지 않음
- `Self-host`: 가중치를 내려받아 운영 가능. 라이선스 및 법률 적합성은 별도 확인 필요
- `Region available`: 공급사 리전은 있으나 해당 모델의 제공 여부는 미확인
- 작업별 점수: Epoch AI가 직접 실행한 벤치마크만 사용. 외부 기관이 측정한 결과는 원래 이용 조건이 적용되므로 넣지 않음. 여러 실행 중 최고 점수를 사용하고, 결과가 없는 모델은 행을 넣지 않음
- Vals Index: ECI와 별도 지표. 한 버전의 점수만 사용하고 버전을 섞지 않음. vals.ai 모델 페이지의 값을 사용하며, 같은 모델 버전의 결과가 없으면 행을 넣지 않음
- 하네스 점수: 모델과 추론 강도를 고정하고 하네스만 바꾼 결과만 사용. 모델마다 시험된 가장 높은 추론 강도 하나를 사용하고 릴리스를 섞지 않음. `rank`가 1이면 1위 또는 통계적 공동 1위. 평균은 이 페이지에서 계산
- 동급 모델: ECI 차이 3점 이내
- `min_memory_gb`: 공개된 가장 작은 빌드의 실행 하한. 속도와 품질을 보장하지 않음
- 지역별 권장 구성: 해당 지역 리전에 제공된다고 클라우드 사업자가 밝힌 구성만 사용. 확인하지 못하면 `None confirmed`로 표시. 재고와 할당량, 실제 성능은 확인하지 않음
- `Compressed build`의 구성은 메모리 용량으로 추정한 값이며 시험하지 않음

## 출처

- 성능 지수: Epoch AI, Epoch Capabilities Index, https://epoch.ai/eci (CC BY 4.0). 표시할 때 소수점 첫째 자리로 반올림
- 산출 방법론: https://epoch.ai/data/eci-documentation/methodology
- 벤치마크 목록과 실행 주체: https://epoch.ai/data/eci-documentation/data
- 벤치마크 난이도: https://epoch.ai/data/edi_scores.csv
- 작업별 점수: Epoch AI, Capabilities & benchmarking, https://epoch.ai/benchmarks/use-this-data (CC BY 4.0)
- Vals Index: Vals AI, https://www.vals.ai/benchmarks/vals_index (© Vals AI, CC BY 아님. 사이트에서 별도의 재사용 조건을 찾지 못함)
- 하네스 점수: Niklaus, Belkada, Harness Leaderboard, https://huggingface.co/spaces/harness-hub/harness-leaderboard (Apache 2.0). 원본 데이터: https://huggingface.co/buckets/harness-hub/harness-leaderboard
- Gemini 가격: https://aistudio.google.com/docs/pricing
- Claude 가격: https://bearly.ai/guides/claude-api-pricing (2차 출처)
- OpenAI 가격: https://bearly.ai/guides/openai-api-pricing, https://justpricing.com/openai-api-pricing (2차 출처)
- DeepSeek 가격: https://atomicagent.io/blog/deepseek-v4-1-flash-1214/ (2차 출처)
- Mistral 가격·라이선스: https://technspire.com/en/blog/mistral-5-is-open-weight-until-the-group-earns-1-billion
- Kimi·Qwen·GLM 가격, Alibaba 리전: https://agentpedia.codes/blog/where-to-run-deepseek-kimi-qwen-glm-api-providers (2차 출처)
- 출시일: `data/models.csv`의 `release_url`. Tencent Hy4는 보도자료 전재본, Qwen4 35B A3B는 2차 출처
- 가중치 공개 여부: 각 공급사의 Hugging Face 저장소
- Amazon Ergo 가격: https://huggingface.co/Amazon-FMR/Ergo
- 하드웨어: `data/hardware.csv`의 `source_url`
- 지역별 권장 구성과 수출 규제: `data/infra.csv`의 `source_url`과 `cloud_url`, `data/infra_regions.csv`의 `rules_url`
- 지역 정책: `data/regions.csv`의 `source_url`
